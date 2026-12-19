#!/usr/bin/env python3
"""Regenerate the site's HTML pages from src/templates/ and content/*.json.

The "Build site" workflow runs this after every change published on main, so
the pages always match content/*.json and /admin.

    pip install jinja2
    python3 src/build.py
"""
import datetime
import re
import unicodedata
import hashlib
import json
import math
from pathlib import Path

import yaml
from jinja2 import Environment, FileSystemLoader, select_autoescape

import cv_page

ROOT = Path(__file__).resolve().parent.parent
# The site's public address. With a custom domain, the CNAME file at the repo root holds it
# (GitHub Pages reads the same file); without one, the github.io address is used.
_cname = ROOT / "CNAME"
SITE_HOST = (_cname.read_text(encoding="utf-8").strip() if _cname.exists() else "") or "ndrshfflr.github.io"
SITE_URL = "https://" + SITE_HOST + "/"

# Words the field log page uses (assets/fieldlog.js).
UI = {
    "en": {
        "close": "Close",
        "loading": "Loading…",
        "flSpecies": "Species",
        "flRecords": "Records",
        "flThisYear": "New this year",
        "flFilter": "Show one group",
        "flAll": "All",
        "flSearch": "Search the log",
        "flSortLabel": "Sort",
        "flSortNumber": "In the order found",
        "flSortNewest": "Newest first",
        "flSortAz": "A–Z",
        "flSortMost": "Most records",
        "flNoMatch": "Nothing in the log matches that.",
        "flFirst": "First found",
        "flLast": "Last seen",
        "flNew": "New",
        "flNotebook": "My notebook",
        "flOpenRecord": "Open the record",
        "flSynced": "Last synced",
        "flOf": "of",
        "flFromBlog": "From the blog",
        "flRefPhoto": "Reference photo, not mine",
        "flRefShort": "Ref. photo",
        "flGroups": {"fungi": "Fungi", "birds": "Birds", "insects": "Insects", "arachnids": "Spiders & kin", "mammals": "Mammals", "herps": "Amphibians & reptiles", "fish": "Fish", "molluscs": "Molluscs", "plants": "Plants", "other": "Other"},
    },
    "da": {
        "close": "Luk",
        "loading": "Indlæser…",
        "flSpecies": "Arter",
        "flRecords": "Fund",
        "flThisYear": "Nye i år",
        "flFilter": "Vis én gruppe",
        "flAll": "Alle",
        "flSearch": "Søg i fundbogen",
        "flSortLabel": "Sortér",
        "flSortNumber": "I fundrækkefølge",
        "flSortNewest": "Nyeste først",
        "flSortAz": "A–Å",
        "flSortMost": "Flest fund",
        "flNoMatch": "Intet i fundbogen matcher det.",
        "flFirst": "Første fund",
        "flLast": "Senest set",
        "flNew": "Ny",
        "flNotebook": "Min notesbog",
        "flOpenRecord": "Åbn fundet",
        "flSynced": "Senest synkroniseret",
        "flOf": "af",
        "flFromBlog": "Fra bloggen",
        "flRefPhoto": "Referencefoto, ikke mit eget",
        "flRefShort": "Ref.-foto",
        "flGroups": {"fungi": "Svampe", "birds": "Fugle", "insects": "Insekter", "arachnids": "Edderkopper m.fl.", "mammals": "Pattedyr", "herps": "Padder & krybdyr", "fish": "Fisk", "molluscs": "Bløddyr", "plants": "Planter", "other": "Andet"},
    },
}

# Wording shared by the stone circle and the worlds behind it (header, seasons,
# rune language) — see src/templates/world.html.j2 and assets/world.js.
WORLD_UI = {
    "en": {
        "language": "Language", "runesName": "Runes (long-branch Younger Futhark)",
        "seasons": {"winter": "Winter", "spring": "Spring", "summer": "Summer", "autumn": "Autumn"},
        "tod": {"night": "night", "dawn": "dawn", "dusk": "dusk", "day": "day"},
        "todaySeason": "Today's season", "today": "today", "todayHint": "(today)",
        "seasonAria": "Season: {s}. Change season", "chooseSeason": "Choose a season",
        "aa": "Show the text in Latin letters", "back": "Back to the circle", "ret": "return", "retMore": "to the circle",
        "toMoon": "Fly to the moon", "toSun": "Fly to the sun", "toEarth": "Fly back to the circle", "flyBack": "Fly back",
    },
    "da": {
        "language": "Sprog", "runesName": "Runer (yngre futhark, langkvist)",
        "seasons": {"winter": "Vinter", "spring": "Forår", "summer": "Sommer", "autumn": "Efterår"},
        "tod": {"night": "nat", "dawn": "daggry", "dusk": "skumring", "day": "dag"},
        "todaySeason": "Dagens årstid", "today": "i dag", "todayHint": "(i dag)",
        "seasonAria": "Årstid: {s}. Skift årstid", "chooseSeason": "Vælg en årstid",
        "aa": "Vis teksten med latinske bogstaver", "back": "Tilbage til cirklen", "ret": "tilbage", "retMore": "til cirklen",
        "toMoon": "Flyv til månen", "toSun": "Flyv til solen", "toEarth": "Flyv tilbage til cirklen", "flyBack": "Flyv tilbage",
    },
}

# The entry page (the stone circle of portals, index.html / da.html).
# Names, portals and the small menu live in content/entry.json + entry.da.json.
ENTRY_UI = {
    "en": {
        "worlds": "Worlds", "prev": "Turn to the previous world", "next": "Turn to the next world",
        "choosePortal": "Choose a world", "notesTools": "Notes and tools", "ofN": "{i} of {n}",
        "comingSoon": "This world is still being built",
    },
    "da": {
        "worlds": "Verdener", "prev": "Drej til forrige verden", "next": "Drej til næste verden",
        "choosePortal": "Vælg en verden", "notesTools": "Noter og værktøjer", "ofN": "{i} af {n}",
        "comingSoon": "Denne verden er stadig under opbygning",
    },
}

# The photography world (photography.html / photography.da.html).
# Photos, captions, weights and the page look live in content/gallery.json.
PHOTO_UI = {
    "en": {
        "gridLabel": "Photographs", "empty": "No photos yet.", "photoN": "Photo {i}",
        "readPost": "Read the post", "readPostTitle": "Read the post: {t}", "inFieldlog": "In the field log",
        "close": "Close", "prevPhoto": "Previous photo", "nextPhoto": "Next photo", "count": "{i} of {n}",
        "gear": "My gear", "show": "Show", "hide": "Hide", "views": "Ways to look at the photos",
        "stream": "Stream", "albums": "Albums", "trips": "Field trips", "allAlbums": "All albums",
        "photosN": "{n} photos", "photo1": "1 photo", "findsN": "{n} finds in the field log", "find1": "1 find in the field log",
        "world": "World", "zoomTo": "Zoom in on {t}", "tripsHere": "{n} trips", "openTrip": "Open the trip {t}",
        "mapLabel": "Map of the field trips", "noAlbums": "No albums yet.", "noTrips": "No field trips yet.",
        "kinds": {"camera": "Interchangeable-lens camera", "compact": "Fixed-lens compact camera", "phone": "Phone",
                  "prime": "Prime lens", "zoom": "Telephoto zoom lens", "other": ""},
    },
    "da": {
        "gridLabel": "Fotografier", "empty": "Ingen fotos endnu.", "photoN": "Foto {i}",
        "readPost": "Læs indlægget", "readPostTitle": "Læs indlægget: {t}", "inFieldlog": "I fundbogen",
        "close": "Luk", "prevPhoto": "Forrige foto", "nextPhoto": "Næste foto", "count": "{i} af {n}",
        "gear": "Mit udstyr", "show": "Vis", "hide": "Skjul", "views": "Måder at se fotografierne på",
        "stream": "Strøm", "albums": "Album", "trips": "Ture", "allAlbums": "Alle album",
        "photosN": "{n} fotos", "photo1": "1 foto", "findsN": "{n} fund i fundbogen", "find1": "1 fund i fundbogen",
        "world": "Verden", "zoomTo": "Zoom ind på {t}", "tripsHere": "{n} ture", "openTrip": "Åbn turen {t}",
        "mapLabel": "Kort over turene", "noAlbums": "Ingen album endnu.", "noTrips": "Ingen ture endnu.",
        "kinds": {"camera": "Systemkamera", "compact": "Kompaktkamera med fast objektiv", "phone": "Telefon",
                  "prime": "Fastobjektiv", "zoom": "Telezoomobjektiv", "other": ""},
    },
}
# The field log in the circle's world (fieldlog.html / fieldlog.da.html): the
# fl* strings from UI above, plus these.
FIELDLOG_UI = {
    "en": {
        "flSortLatest": "Latest sightings first", "flSortNewest": "Newest species first",
        "flFavourites": "Favourites", "flFavourite": "Favourite", "flHasStory": "There's a story about this find",
        "flReadAbout": "Read about this find", "flPhoto": "Photo",
        # only shown to you, when you're signed in (same sign-in as /admin)
        "flEditing": "Editing as", "flFavAdd": "Mark as favourite", "flFavRemove": "Remove from favourites",
        "flUseCover": "Use as cover", "flIsCover": "Cover", "flCoverAuto": "Cover · tap to go back to automatic",
        "flSaving": "Saving…", "flSaved": "Saved. On the site for everyone in a minute or two.", "flSaveFailed": "Couldn't save",
        "flRefresh": "↻ Fetch new finds now", "flRefreshTitle": "Pull your finds from iNaturalist, Svampeatlas, Arter.dk, DOFbasen and eBird now, instead of waiting for tonight",
        "flRefreshAsking": "Starting the sync…", "flRefreshQueued": "Sync waiting to start…", "flRefreshRunning": "Fetching from the sources… (usually 1–3 minutes)",
        "flRefreshDone": "Field log is up to date.", "flRefreshNew": "new records", "flRefreshNone": "No new records.",
        "flRefreshSourceErr": "didn't answer", "flRefreshFailed": "The sync failed", "flRefreshLog": "see the log",
        "flRefreshNoRights": "This sign-in can't start the sync. Sign in through /admin (it asks GitHub for full access), or use a key with “Actions: Read and write”.",
        "flRefreshSlow": "The sync is still running; this page will show the new finds after a reload in a few minutes.",
        "flAddFind": "Add a find", "flAddSighting": "Add a sighting", "flEditFind": "Edit", "flEditFindTitle": "Change this find",
        "flDeleteFind": "Delete", "flDeleteSure": "Sure? Delete", "flHideRec": "Hide", "flHideSp": "Hide this species",
        "flHidden": "Hidden", "flHiddenNone": "Nothing is hidden.", "flHiddenSpecies": "Hidden species", "flHiddenRecords": "Hidden finds",
        "flShowAgain": "Show again", "flGone": "no longer at the source",
        "flFName": "Latin name", "flFCommon": "Common name (English)", "flFCommonDa": "Common name (Danish)", "flFGroup": "Group",
        "flFDate": "Date", "flFPlace": "Place", "flFPlaceHint": "Keep it general, e.g. Rold Skov", "flFNotes": "Note", "flFLink": "Link (optional)",
        "flFPhotosHint": "Photos: add them on the Photos page and link them to this find.",
        "flFSave": "Save", "flFCancel": "Cancel", "flFNeedName": "Give it a Latin name.", "flFNeedDate": "Give it a date.",
    },
    "da": {
        "flSortLatest": "Senest set først", "flSortNewest": "Nyeste arter først",
        "flFavourites": "Favoritter", "flFavourite": "Favorit", "flHasStory": "Der er en historie om dette fund",
        "flReadAbout": "Læs om dette fund", "flPhoto": "Foto",
        "flEditing": "Redigerer som", "flFavAdd": "Markér som favorit", "flFavRemove": "Fjern fra favoritter",
        "flUseCover": "Brug som forsidebillede", "flIsCover": "Forsidebillede", "flCoverAuto": "Forsidebillede · tryk for automatisk",
        "flSaving": "Gemmer…", "flSaved": "Gemt. Synligt for alle om et minut eller to.", "flSaveFailed": "Kunne ikke gemme",
        "flRefresh": "↻ Hent nye fund nu", "flRefreshTitle": "Hent dine fund fra iNaturalist, Svampeatlas, Arter.dk, DOFbasen og eBird nu i stedet for at vente til i nat",
        "flRefreshAsking": "Starter synkroniseringen…", "flRefreshQueued": "Synkroniseringen venter på at starte…", "flRefreshRunning": "Henter fra kilderne… (normalt 1–3 minutter)",
        "flRefreshDone": "Feltloggen er opdateret.", "flRefreshNew": "nye fund", "flRefreshNone": "Ingen nye fund.",
        "flRefreshSourceErr": "svarede ikke", "flRefreshFailed": "Synkroniseringen fejlede", "flRefreshLog": "se loggen",
        "flRefreshNoRights": "Dette login kan ikke starte synkroniseringen. Log ind via /admin (det beder GitHub om fuld adgang), eller brug en nøgle med “Actions: Read and write”.",
        "flRefreshSlow": "Synkroniseringen kører stadig; genindlæs siden om et par minutter for at se de nye fund.",
        "flAddFind": "Tilføj et fund", "flAddSighting": "Tilføj et fund af arten", "flEditFind": "Ret", "flEditFindTitle": "Ret dette fund",
        "flDeleteFind": "Slet", "flDeleteSure": "Sikker? Slet", "flHideRec": "Skjul", "flHideSp": "Skjul denne art",
        "flHidden": "Skjult", "flHiddenNone": "Intet er skjult.", "flHiddenSpecies": "Skjulte arter", "flHiddenRecords": "Skjulte fund",
        "flShowAgain": "Vis igen", "flGone": "findes ikke længere hos kilden",
        "flFName": "Latinsk navn", "flFCommon": "Navn (engelsk)", "flFCommonDa": "Navn (dansk)", "flFGroup": "Gruppe",
        "flFDate": "Dato", "flFPlace": "Sted", "flFPlaceHint": "Hold det generelt, fx Rold Skov", "flFNotes": "Note", "flFLink": "Link (valgfrit)",
        "flFPhotosHint": "Billeder: tilføj dem på billedsiden og knyt dem til fundet.",
        "flFSave": "Gem", "flFCancel": "Annullér", "flFNeedName": "Giv det et latinsk navn.", "flFNeedDate": "Giv det en dato.",
    },
}

# Labdiary (blog), its posts, the CV and other extra pages, and the Bioinformatics
# world — all standing in the circle's world. Wording of the Labdiary comes from
# the "Blog" texts in content/home*.json; the tools from content/tools.json.
GENRES = ("identification", "quiz", "field", "game", "other")  # order of the Workshop's sections
PAGES_UI = {
    "en": {
        "allPosts": "All posts", "readMore": "Read more", "loading": "Loading…", "filterTags": "Filter posts by topic",
        "notFound": "Page not found", "notFoundBody": "Sorry, this page couldn't be found.",
        "postPhotos": "Photos", "photoFieldlog": "In the field log", "downloadPdf": "Download as PDF",
        "toLabdiary": "Back to the labdiary", "openTool": "Open", "coming": "Coming", "toolsLabel": "Tools",
        "noTools": "No tools yet.",
        "genres": {"identification": "Identification", "quiz": "Learning tools", "field": "In the field", "game": "Games", "other": "Other"},
        "genresLabel": "Show apps by genre", "all": "All", "featured": "Featured", "free": "Free", "inBrowser": "In the browser",
        "factsLabel": "About the app",
        "bench": "Bench 01 · instruments for naturalists", "benchStatus": "Bench status", "online": "Online", "inPrep": "In prep",
        "rack": "Rack", "model": "Model", "live": "Live", "teaser": "Teaser", "powerOn": "Power on", "lang": "Lang",
        "calibrating": "calibrating", "decisionAid": "Note · The identification instruments are a decision aid. Confirm important results by microscopy or in a lab.",
    },
    "da": {
        "allPosts": "Alle indlæg", "readMore": "Læs mere", "loading": "Indlæser…", "filterTags": "Filtrér indlæg efter emne",
        "notFound": "Siden blev ikke fundet", "notFoundBody": "Beklager, siden kunne ikke findes.",
        "postPhotos": "Fotos", "photoFieldlog": "I fundbogen", "downloadPdf": "Download som PDF",
        "toLabdiary": "Tilbage til labdagbogen", "openTool": "Åbn", "coming": "På vej", "toolsLabel": "Værktøjer",
        "noTools": "Ingen værktøjer endnu.",
        "genres": {"identification": "Artsbestemmelse", "quiz": "Læringsværktøjer", "field": "I felten", "game": "Spil", "other": "Andet"},
        "genresLabel": "Vis apps efter genre", "all": "Alle", "featured": "Udvalgt", "free": "Gratis", "inBrowser": "I browseren",
        "factsLabel": "Om appen",
        "bench": "Bord 01 · instrumenter til naturfolk", "benchStatus": "Status for bordet", "online": "Online", "inPrep": "På vej",
        "rack": "Rack", "model": "Model", "live": "Live", "teaser": "Teaser", "powerOn": "Tænd", "lang": "Sprog",
        "calibrating": "kalibrerer", "decisionAid": "Note · Bestemmelsesinstrumenterne er en beslutningsstøtte. Bekræft vigtige resultater ved mikroskopi eller i et laboratorium.",
    },
}

PHOTO_META = {
    "en": {"description": "Photographs by Pieter Shiffler Carpentier."},
    "da": {"description": "Fotografier af Pieter Shiffler Carpentier."},
}
PHOTO_POS = {"center": "50% 50%", "top": "50% 18%", "bottom": "50% 82%", "left": "22% 50%", "right": "78% 50%"}

ENTRY_META = {
    "en": {
        "title": "Pieter Shiffler Carpentier — Biologist · Mycologist · Animist",
        "description": "Pieter Shiffler Carpentier, MSc Biology — indoor microbiology, fungiculture, foraging, conservation, small worlds, nature photography and a workshop of digital tools and games.",
        "ogDescription": "Biologist, mycologist and animist. Step through a portal: indoor microbiology, fungiculture, foraging, conservation, small worlds, photography and a workshop of tools and games.",
    },
    "da": {
        "title": "Pieter Shiffler Carpentier — Biolog · Mykolog · Animist",
        "description": "Pieter Shiffler Carpentier, MSc Biologi — indeklimamikrobiologi, svampedyrkning, sankning, naturbevarelse, små verdener, naturfotografi og et værksted med digitale værktøjer og spil.",
        "ogDescription": "Biolog, mykolog og animist. Træd gennem en portal: indeklimamikrobiologi, svampedyrkning, sankning, naturbevarelse, små verdener, fotografi og et værksted med værktøjer og spil.",
    },
}

META = {
    "en": {
        "title": "Pieter Shiffler Carpentier — Mould, Indoor Microbiology & Mycology",
        "description": "Pieter Shiffler Carpentier, MSc Biology — indoor microbiology specialist and mycologist. Mould and damp sampling, lab analysis and remediation guidance.",
        "ogDescription": "MSc Biology — indoor microbiology specialist, mycologist, and guide to the world of fungi.",
    },
    "da": {
        "title": "Pieter Shiffler Carpentier — Skimmelsvamp, indeklima & mykologi",
        "description": "Pieter Shiffler Carpentier, MSc Biologi — specialist i indeklimamikrobiologi og mykolog. Prøvetagning og laboratorieanalyse af skimmel og fugt samt rådgivning om udbedring.",
        "ogDescription": "MSc Biologi — specialist i indeklimamikrobiologi, mykolog og guide til svampenes verden.",
    },
}

# Pages are linked by clean addresses (cv, not cv.html): GitHub Pages serves cv.html for /cv,
# and old .html links keep working because the files keep their names. page_file() gives the
# file a clean address is written to; clean_link() tidies a link typed in the CMS.
ENTRY = {"en": "./", "da": "da"}
PHOTOGRAPHY = {"en": "photography", "da": "photography.da"}
BLOG = {"en": "blog", "da": "blog.da"}
FIELDLOG = {"en": "fieldlog", "da": "fieldlog.da"}
POST = {"en": "post", "da": "post.da"}
BIOINFO = {"en": "workshop", "da": "workshop.da"}  # the Workshop (was Bioinformatics)
MOON = {"en": "moon", "da": "moon.da"}
SUN = {"en": "sun", "da": "sun.da"}


def page_file(href):
    """The file a clean address is served from: ./ → index.html, cv.da → cv.da.html."""
    return "index.html" if href in ("", "./", "/") else href + ".html"


def site_url(href):
    """The full address of a page, for canonical links and the sitemap."""
    return SITE_URL + ("" if href in ("", "./", "/") else href.lstrip("/"))


def clean_link(link):
    """A site-internal link without .html (and index.html → the folder); other links unchanged."""
    link = str(link or "")
    if not link or re.match(r"^[a-z][a-z0-9+.-]*:|^//|^#", link, re.I):
        return link
    m = re.match(r"^([^?#]*?)(?:(^|/)index)?\.html([?#].*)?$", link)
    if not m:
        return link
    path = m.group(1) + (m.group(2) or "")
    return (path or "./") + (m.group(3) or "")

# The moon and the sun (moon.html, sun.html + .da.html): the disc in the sky is a link that
# lands you there — the moon at dusk and night, the sun by day. What they show is worked
# out in the browser (assets/sky.js); these are its words.
SKY_DAYS = {"en": {"today": "today", "tomorrow": "tomorrow", "inDays": "in {n} days"},
            "da": {"today": "i dag", "tomorrow": "i morgen", "inDays": "om {n} dage"}}
SKY_UI = {
    "moon": {"en": dict(SKY_DAYS["en"], heading="The Moon", intro="Tonight's moon and the phases to come",
                        tonight="Moon tonight", lit="{p}% lit", month="The month's eight phases", phaseOf="Tonight is phase {n} of 8",
                        nextPhases="Next phases", moonlight="Moonlight, next 30 days", in30="in 30 days",
                        phases=["New moon", "Waxing crescent", "First quarter", "Waxing gibbous",
                                "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"]),
             "da": dict(SKY_DAYS["da"], heading="Månen", intro="Månen i nat og de næste faser",
                        tonight="Månen i nat", lit="{p} % oplyst", month="Månedens otte faser", phaseOf="I nat er fase {n} af 8",
                        nextPhases="Næste faser", moonlight="Månelys de næste 30 dage", in30="om 30 dage",
                        phases=["Nymåne", "Tiltagende månesegl", "Første kvarter", "Tiltagende måne",
                                "Fuldmåne", "Aftagende måne", "Sidste kvarter", "Aftagende månesegl"])},
    "sun": {"en": dict(SKY_DAYS["en"], heading="The Sun", intro="Golden hour, blue hour and the length of the day",
                       nextGolden="Next golden hour", goldenNow="Golden hour now", goldenTomorrow="Golden hour tomorrow",
                       startsIn="starts in {t}", endsIn="ends in {t}", dur="{h} h {m} min", durMin="{m} min",
                       todayTitle="Today", tomorrowTitle="Tomorrow",
                       golden="Golden hour", blue="Blue hour", sunrise="Sunrise", sunset="Sunset", ribbon="Today's light",
                       goldenTimes="Golden hour {t}", daylight="Daylight {h} h {m} min, {d} min tomorrow",
                       cph="Copenhagen", here="Where you are", useHere="Use my location", useCph="Back to Copenhagen",
                       finding="Finding you…", locError="Couldn't get your location",
                       privacy="Worked out in your browser. Your location is never sent anywhere.",
                       noSun="The sun doesn't rise or set here today"),
            "da": dict(SKY_DAYS["da"], heading="Solen", intro="Gylden time, blå time og dagens længde",
                       nextGolden="Næste gyldne time", goldenNow="Gylden time nu", goldenTomorrow="Gylden time i morgen",
                       startsIn="begynder om {t}", endsIn="slutter om {t}", dur="{h} t {m} min", durMin="{m} min",
                       todayTitle="I dag", tomorrowTitle="I morgen",
                       golden="Gylden time", blue="Blå time", sunrise="Solopgang", sunset="Solnedgang", ribbon="Dagens lys",
                       goldenTimes="Gylden time {t}", daylight="Dagslys {h} t {m} min, {d} min i morgen",
                       cph="København", here="Der hvor du er", useHere="Brug min placering", useCph="Tilbage til København",
                       finding="Finder dig …", locError="Kunne ikke finde din placering",
                       privacy="Regnes ud i din browser. Din placering sendes ingen steder hen.",
                       noSun="Solen står ikke op eller går ned her i dag")},
}
CV = {"en": "cv", "da": "cv.da"}


def load(name):
    return json.loads((ROOT / "content" / name).read_text(encoding="utf-8"))


MONTHS = {
    "en": ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    "da": ["januar", "februar", "marts", "april", "maj", "juni", "juli", "august", "september", "oktober", "november", "december"],
}


def load_posts():
    """Blog posts written in the CMS live in content/posts/*.md (front matter +
    markdown). They are listed newest first; the "Build site" workflow re-runs this
    script when a post is published."""
    posts = []
    for f in sorted((ROOT / "content" / "posts").glob("*.md")):
        text = f.read_text(encoding="utf-8")
        m = re.match(r"^---\s*\n(.*?)\n---\s*\n?(.*)$", text, re.S)
        meta = (yaml.safe_load(m.group(1)) or {}) if m else {}
        if not meta.get("title"):
            continue
        raw = meta.get("date") or f.stem[:10]
        if isinstance(raw, datetime.datetime):
            date = raw.date()
        elif isinstance(raw, datetime.date):
            date = raw
        else:
            try:
                date = datetime.date.fromisoformat(str(raw)[:10])
            except ValueError:
                date = datetime.date.today()
        tags = meta.get("tags") or []
        if isinstance(tags, str):
            tags = [t.strip() for t in tags.split(",") if t.strip()]
        posts.append({
            "slug": f.stem, "title": str(meta["title"]), "summary": str(meta.get("summary") or "").strip(),
            "cover": meta.get("cover") or "", "tags": [str(t) for t in tags], "language": meta.get("language") or "",
            "date": date, "date_iso": date.isoformat(),
            "date_label": {"en": f"{date.day} {MONTHS['en'][date.month - 1]} {date.year}",
                           "da": f"{date.day}. {MONTHS['da'][date.month - 1]} {date.year}"},
        })
    posts.sort(key=lambda p: (p["date"], p["slug"]), reverse=True)
    return posts


def jsonld(d, lang):
    socials = [s["url"] for s in d["contact"].get("socials", []) if s.get("url", "").startswith("http")]
    person = {
        "@context": "https://schema.org",
        "@type": "Person",
        "name": "Pieter Shiffler Carpentier",
        "jobTitle": "Indoor Microbiology Specialist & Mycologist" if lang == "en" else "Specialist i indeklimamikrobiologi & mykolog",
        "description": META[lang]["ogDescription"],
        "url": site_url(ENTRY[lang]),
        "email": "mailto:" + d["contact"]["email"],
        "alumniOf": {"@type": "CollegeOrUniversity", "name": "University of Copenhagen"},
        "knowsAbout": ["Mycology", "Indoor microbiology", "Mould", "Building moisture damage", "Fungal identification", "Mushroom cultivation"],
        "knowsLanguage": ["da", "en"],
    }
    if socials:
        person["sameAs"] = socials
    return person


def asset_version(rel):
    """Short content hash, appended as ?v=… so browsers fetch a changed file
    immediately instead of serving a cached copy. Re-run this script after
    editing a stylesheet or script so the hash updates."""
    return hashlib.sha1((ROOT / rel).read_bytes()).hexdigest()[:8]


def world_ui(page_ui):
    return {lang: dict(WORLD_UI[lang], **page_ui[lang]) for lang in ("en", "da")}


def render_world_page(env, tpl, files, lang, **ctx):
    """One page built on src/templates/world.html.j2 (the circle's sky, header
    and rune language). files = {"en": "x.html", "da": "x.da.html"}."""
    html = env.get_template(tpl).render(
        template_name=tpl, lang=lang, site_url=SITE_URL, entry_href=ENTRY[lang], lang_hrefs=files, **ctx)
    (ROOT / page_file(files[lang])).write_text(html, encoding="utf-8")
    print("wrote", page_file(files[lang]))


WEIGHT_CELLS = {1: (1, 1), 2: (2, 1), 3: (2, 2), 4: (3, 2), 5: (3, 3)}


def photo_cells(p, weight):
    """How many grid cells a photo spans (columns, rows). Width and height (1–3 each, set on the page)
    win; without them the old size 1–5 gives the shape."""
    def cells(v):
        try:
            return min(3, max(1, int(v)))
        except (TypeError, ValueError):
            return 0
    w, h = cells(p.get("width")), cells(p.get("height"))
    if w or h:
        return w or 1, h or 1
    return WEIGHT_CELLS.get(weight, (1, 1))


def album_id(name, taken=()):
    base = re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", str(name).lower().replace("æ", "ae").replace("ø", "oe").replace("å", "aa"))
                  .encode("ascii", "ignore").decode()).strip("-") or "album"
    i, out = 2, base
    while out in taken:
        out, i = f"{base}-{i}", i + 1
    return out


def photo_albums(gallery_doc):
    """The albums of the photography page, in their order (content/gallery.json → albums:
    id, name, Danish name, cover, photos in their order). Only photos on the photography
    page count. Album names still written on a photo (the old way) are added on."""
    on_page = {str(p["image"]) for p in gallery_doc.get("images") or [] if p and p.get("image") and p.get("onPhotoPage") is not False}
    albums, by_name = [], {}
    for a in gallery_doc.get("albums") or []:
        name = str((a or {}).get("name") or "").strip()
        if not name:
            continue
        aid = str(a.get("id") or "").strip()
        aid = aid if re.match(r"^[a-z0-9-]+$", aid) and aid not in {x["slug"] for x in albums} else album_id(name, {x["slug"] for x in albums})
        photos = []
        for x in a.get("photos") or []:
            x = str(x or "")
            if x in on_page and x not in photos:
                photos.append(x)
        cover = str(a.get("cover") or "")
        albums.append({"slug": aid, "name": name, "nameDa": str(a.get("nameDa") or "").strip(),
                       "cover": cover if cover in photos else "", "images": photos})
        by_name[name.lower()] = albums[-1]
    for p in gallery_doc.get("images") or []:  # the old way: album names on the photo
        if not p or str(p.get("image") or "") not in on_page:
            continue
        for name in p.get("albums") or []:
            name = str(name or "").strip()
            if not name:
                continue
            if name.lower() not in by_name:
                albums.append({"slug": album_id(name, {x["slug"] for x in albums}), "name": name, "nameDa": "", "cover": "", "images": []})
                by_name[name.lower()] = albums[-1]
            if p["image"] not in by_name[name.lower()]["images"]:
                by_name[name.lower()]["images"].append(str(p["image"]))
    return albums


def photo_extras(gallery_doc, photos, titles):
    """The gear, the albums and the field trips of the photography page (content/gallery.json)."""
    gear = []
    for g in gallery_doc.get("gear") or []:
        name = str((g or {}).get("name") or "").strip()
        if name:
            kind = g.get("kind") if g.get("kind") in ("camera", "compact", "phone", "prime", "zoom") else "other"
            gear.append({"name": name, "kind": kind})

    albums = photo_albums(gallery_doc)

    # when a photo was taken: its sighting's date, else its kept metadata's date, else the date its file name starts with
    fl = load("fieldlog.json")
    obs = load("observations.json")
    records = [r for r in obs.get("items") or [] if r.get("date")]
    manual = {m.get("id"): m for m in fl.get("manual") or [] if m and m.get("id")}
    records += [{"date": m.get("date"), "name": m.get("name"), "place": m.get("place") or ""} for m in manual.values() if m.get("date")]
    by_id = {r.get("id"): r for r in obs.get("items") or [] if r.get("id")}

    def sighting(sid):
        sid = str(sid or "")
        if sid.startswith("manual:"):
            return manual.get(sid[7:])
        return by_id.get(sid)

    def taken(p):
        """When a photo was taken: its sighting's date, else the date kept in its metadata, else the date its file name starts with."""
        for sid in p.get("sightings") or []:
            s = sighting(sid)
            if s and s.get("date"):
                return s["date"][:10], s.get("place") or ""
        if re.match(r"^\d{4}-\d{2}-\d{2}", str(p.get("taken") or "")):
            return str(p["taken"])[:10], ""
        m = re.match(r"(\d{4}-\d{2}-\d{2})", (p.get("image") or "").split("/")[-1])
        return (m.group(1) if m else ""), ""

    trips = []
    for t in gallery_doc.get("trips") or []:
        t = t or {}
        name = str(t.get("name") or "").strip()
        try:
            lat, lon = float(t.get("lat")), float(t.get("lon"))
        except (TypeError, ValueError):
            continue
        if not name or not (-90 <= lat <= 90 and -180 <= lon <= 180):
            continue
        start = str(t.get("from") or "")[:10]
        end = str(t.get("to") or "")[:10] or start
        match = str(t.get("placeMatch") or "").strip().lower()
        pics = [str(x) for x in t.get("photos") or [] if x]
        if start and t.get("gather", True) is not False:
            for p in gallery_doc.get("images") or []:
                if not p or not p.get("image"):
                    continue
                day, place = taken(p)
                if day and start <= day <= end and not (match and place and match not in place.lower()) and p["image"] not in pics:
                    pics.append(str(p["image"]))
        finds = [r for r in records if start and start <= (r.get("date") or "")[:10] <= end
                 and not (match and match not in (r.get("place") or "").lower())]
        species = []
        for r in finds:
            n = str(r.get("name") or "").strip()
            if n and n not in species:
                species.append(n)
        post = str(t.get("post") or "")
        trips.append({"id": re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "trip", "name": name,
                      "nameDa": str(t.get("nameDa") or "").strip(), "from": start, "to": end,
                      "place": str(t.get("place") or ""), "placeDa": str(t.get("placeDa") or ""),
                      "lat": round(lat, 4), "lon": round(lon, 4), "images": pics,
                      "finds": len(finds), "species": species[:8],
                      "post": post if re.match(r"^[A-Za-z0-9._-]+$", post) else "", "postTitle": titles.get(post, "")})
    trips.sort(key=lambda x: x["from"] or "", reverse=True)
    # photos a trip shows that aren't in the stream (field-log-only): what the viewer needs for them
    shown = {p["image"] for p in photos}
    more = {}
    for p in gallery_doc.get("images") or []:
        img = str((p or {}).get("image") or "")
        if img and img not in shown and any(img in t["images"] for t in trips):
            post = str(p.get("post") or "")
            more[img] = {"image": img, "caption": str(p.get("caption") or ""), "pos": PHOTO_POS.get(p.get("focus"), PHOTO_POS["center"]),
                         "post": post if re.match(r"^[A-Za-z0-9._-]+$", post) else "",
                         "species": [str(x) for x in (p.get("species") if isinstance(p.get("species"), list) else [p.get("species")]) if x]}
    for t in trips:
        t["images"] = [i for i in t["images"] if i in shown or i in more]
    return {"gear": gear, "albums": albums, "trips": trips, "more": more}


def render_photography(env, entry, gallery_doc, posts, versions):
    """photography.html / photography.da.html: one mosaic of weighted photos."""
    titles = {p["slug"]: p["title"] for p in posts}
    photos = []
    for p in gallery_doc.get("images", []):
        if not p.get("image") or p.get("onPhotoPage") is False:  # field-log-only photos stay off this page
            continue
        try:
            weight = min(5, max(1, round(float(p.get("weight") or 1))))
        except (TypeError, ValueError):
            weight = 1
        post = str(p.get("post") or "")
        c, r = photo_cells(p, weight)
        photos.append({  # same keys, same order as normalise() in assets/photos.js
            "image": str(p["image"]), "caption": str(p.get("caption") or ""), "weight": weight, "c": c, "r": r,
            "pos": PHOTO_POS.get(p.get("focus"), PHOTO_POS["center"]),
            "post": post if re.match(r"^[A-Za-z0-9._-]+$", post) else "",
            "species": [str(x) for x in (p.get("species") if isinstance(p.get("species"), list) else [p.get("species")]) if x],
        })
    look = "darkroom" if gallery_doc.get("look") == "darkroom" else "sky"
    intro = gallery_doc.get("intro") or {}
    portal = {lang: next((x for x in entry[lang]["portals"] if x.get("key") == "photography"), {}) for lang in ("en", "da")}
    text = {lang: {"heading": portal[lang].get("name") or ("Photography" if lang == "en" else "Fotografi"),
                   "intro": str(intro.get(lang) or "") if isinstance(intro, dict) else ""} for lang in ("en", "da")}
    cover = max(photos, key=lambda p: p["c"] * p["r"], default=None)  # the biggest photo is the social preview
    extras = photo_extras(gallery_doc, photos, titles)
    ui = world_ui(PHOTO_UI)
    for lang in ("en", "da"):
        alternates = [{"hreflang": l, "href": site_url(PHOTOGRAPHY[l])} for l in ("en", "da")]
        meta = {"title": text[lang]["heading"] + " — Pieter Shiffler Carpentier",
                "description": text[lang]["intro"] or PHOTO_META[lang]["description"],
                "canonical": site_url(PHOTOGRAPHY[lang]), "alternates": alternates,
                "image": (SITE_URL + cover["image"].lstrip("/")) if cover else ""}
        meta["ogDescription"] = meta["description"]
        render_world_page(
            env, "photography.html.j2", PHOTOGRAPHY, lang,
            ui=ui[lang], meta=meta, jsonld=None, v=versions, world_class="scrolls" + (" look-darkroom" if look == "darkroom" else ""),
            world_data={"page": lang, "ui": ui},
            heading=text[lang]["heading"], intro=text[lang]["intro"], rune=portal[lang].get("rune") or "ᛋ",
            photos=[dict(p, post_title=titles.get(p["post"], "")) for p in photos],
            gear=extras["gear"], has_trips=bool(extras["trips"]),
            data={"photos": photos, "posts": titles,
                  "text": text, "fieldlog": FIELDLOG, **extras,
                  # for editing on the page (assets/photos-edit.js): fetched only when the owner is signed in
                  "edit": dict(edit_backend(), v={"core": versions["editcorejs"], "js": versions["photoseditjs"], "css": versions["photoseditcss"]})},
        )


def edit_backend():
    """Where edits made on the site itself are saved, and how to sign in: the same as /admin."""
    cms = yaml.safe_load((ROOT / "admin" / "config.yml").read_text(encoding="utf-8"))["backend"]
    return {"repo": cms["repo"], "branch": cms.get("branch", "main"),
            "proxy": cms.get("base_url", ""), "authEndpoint": cms.get("auth_endpoint", "auth")}


def render_upload(env, posts, versions):
    """upload.html: the Photos page — every picture on the site, and one New form (not linked, not indexed)."""
    data = {
        **edit_backend(),
        "photography": PHOTOGRAPHY["en"], "fieldlog": FIELDLOG["en"], "post": POST["en"],
        "posts": [{"slug": p["slug"], "title": p["title"], "date": p["date_iso"]} for p in posts],
    }
    html = env.get_template("upload.html.j2").render(data=data, v=versions, photography_href=PHOTOGRAPHY["en"])
    (ROOT / "upload.html").write_text(html, encoding="utf-8")
    print("wrote upload.html")


def render_fieldlog(env, content, posts, versions):
    """fieldlog.html / fieldlog.da.html: the field log, standing in the circle's world."""
    page_ui = {lang: dict({k: v for k, v in UI[lang].items() if k.startswith("fl")},
                          loading=UI[lang]["loading"], close=UI[lang]["close"], **FIELDLOG_UI[lang]) for lang in ("en", "da")}
    ui = world_ui(page_ui)
    text = {lang: content[lang]["fieldlog"] for lang in ("en", "da")}
    cms = yaml.safe_load((ROOT / "admin" / "config.yml").read_text(encoding="utf-8"))["backend"]
    for lang in ("en", "da"):
        fl = text[lang]
        alternates = [{"hreflang": l, "href": site_url(FIELDLOG[l])} for l in ("en", "da")]
        description = fl["intro"][:155].rsplit(" ", 1)[0] + ("…" if len(fl["intro"]) > 155 else "")
        meta = {"title": fl["heading"] + " — Pieter Shiffler Carpentier", "description": description, "ogDescription": description,
                "canonical": site_url(FIELDLOG[lang]), "alternates": alternates}
        render_world_page(
            env, "fieldlog.html.j2", FIELDLOG, lang,
            t=fl, ui=ui[lang], meta=meta, jsonld=None, v=versions, world_class="scrolls fl-world",
            world_data={"page": lang, "ui": ui}, rune="ᚱ",
            data={"text": text, "posts": {p["slug"]: p["title"] for p in posts},
                  "repo": cms["repo"], "branch": cms.get("branch", "main")},
        )


def menu_item(entry, lang, link_start, fallback):
    """The name and rune of a small-menu item (or portal), found by its link."""
    for m in entry[lang].get("menu", []) + entry[lang].get("portals", []):
        if str(m.get("link") or "").startswith(link_start):
            return {"name": m.get("name") or fallback, "rune": m.get("rune") or ""}
    return {"name": fallback, "rune": ""}


def render_pages(env, content, entry, posts, versions):
    """The Labdiary (blog.html), posts (post.html) and the Bioinformatics world,
    in the circle's world."""
    ui = world_ui(PAGES_UI)
    tools_doc = load("tools.json")
    for lang in ("en", "da"):
        other = "da" if lang == "en" else "en"
        b = content[lang]["blog"]
        lab = menu_item(entry, lang, "blog", "Labdiary" if lang == "en" else "Labdagbog")
        tags = []
        for p in posts:
            for t in p["tags"]:
                if t not in tags:
                    tags.append(t)
        common = dict(ui=ui[lang], jsonld=None, v=versions, world_class="scrolls pg-world",
                      world_data={"page": lang, "ui": ui}, labdiary_href=BLOG[lang], post_href=POST[lang])
        description = b["intro"][:155]
        render_world_page(
            env, "blog.html.j2", BLOG, lang,
            meta={"title": lab["name"] + " — Pieter Shiffler Carpentier", "description": description, "ogDescription": description,
                  "canonical": site_url(BLOG[lang]), "alternates": [{"hreflang": l, "href": site_url(BLOG[l])} for l in ("en", "da")]},
            heading=lab["name"], rune=lab["rune"] or "ᚬ", b=b, posts=posts, tags=tags, **common)
        render_world_page(
            env, "post.html.j2", POST, lang,
            meta={"title": lab["name"] + " — Pieter Shiffler Carpentier", "description": description, "ogDescription": description,
                  "canonical": "", "alternates": []},
            rune=lab["rune"] or "ᚬ", **common)
        bio = next((p for p in entry[lang]["portals"] if p.get("key") == "bioinformatics"), {})
        heading = bio.get("name") or ("Workshop" if lang == "en" else "Værksted")
        intro = (tools_doc.get("intro") or {}).get(lang) or ""
        tools = []
        for t in tools_doc.get("tools", []):
            desc = t.get("description") or {}
            tools.append({"name": str(t.get("name") or ""), "link": clean_link(t.get("link")),
                          "status": "coming" if t.get("status") == "coming" or not t.get("link") else "teaser" if t.get("status") == "teaser" else "live",
                          "text": str(desc.get(lang) or desc.get(other) or ""),
                          "genre": t.get("genre") if t.get("genre") in GENRES else "other",
                          "tagline": str((t.get("tagline") or {}).get(lang) or (t.get("tagline") or {}).get(other) or ""),
                          "icon": str(t.get("icon") or "flask"), "cover": str(t.get("cover") or "").lstrip("/"),
                          "languages": str(t.get("languages") or ""),
                          "model": str(t.get("model") or "").strip(),
                          "specs": [{"label": str((sp.get("label") or {}).get(lang) or (sp.get("label") or {}).get(other) or ""),
                                     "value": str((sp.get("value") or {}).get(lang) or (sp.get("value") or {}).get(other) or "")}
                                    for sp in (t.get("specs") or []) if isinstance(sp, dict)]})
        for t in tools:
            t["genreName"] = PAGES_UI[lang]["genres"][t["genre"]]
            t["specs"] = [sp for sp in t["specs"] if sp["label"] and sp["value"]]
        groups = [{"key": g, "name": PAGES_UI[lang]["genres"][g], "tools": [t for t in tools if t["genre"] == g]} for g in GENRES]
        groups = [dict(g, rack="ABCDEFGH"[i]) for i, g in enumerate(gr for gr in groups if gr["tools"])]
        n_live = sum(1 for t in tools if t["status"] != "coming")   # can be opened: live ones and teasers
        n_coming = sum(1 for t in tools if t["status"] != "live")  # still in prep: coming ones and teasers
        bdesc = intro or ", ".join(t["name"] for t in tools)
        render_world_page(
            env, "bioinformatics.html.j2", BIOINFO, lang,
            meta={"title": heading + " — Pieter Shiffler Carpentier", "description": bdesc, "ogDescription": bdesc,
                  "canonical": site_url(BIOINFO[lang]), "alternates": [{"hreflang": l, "href": site_url(BIOINFO[l])} for l in ("en", "da")]},
            heading=heading, rune=bio.get("rune") or "ᚼ", intro=intro, tools=tools, groups=groups,
            n_live=n_live, n_coming=n_coming, **common)


def render_sky(env, versions):
    """moon.html and sun.html (+ .da.html): the moon or the sun, landed on. The moon's phases
    and the sun's golden hour are drawn by assets/sky.js."""
    for body, files in (("moon", MOON), ("sun", SUN)):
        ui = world_ui(SKY_UI[body])
        for lang in ("en", "da"):
            t = SKY_UI[body][lang]
            render_world_page(
                env, "sky.html.j2", files, lang, body=body,
                meta={"title": t["heading"] + " — Pieter Shiffler Carpentier", "description": t["intro"],
                      "ogDescription": t["intro"], "canonical": site_url(files[lang]),
                      "alternates": [{"hreflang": l, "href": site_url(files[l])} for l in ("en", "da")]},
                ui=ui[lang], jsonld=None, v=versions, world_class="sky-world " + body + "-world", world_data={"page": lang, "ui": ui})


def render_cv(env, content, entry, posts, versions):
    """cv.html / cv.da.html: the CV on the road down from the mountain (content/cv.json,
    prepared by src/cv_page.py). The English text is shown on both pages; the page's
    own words (headings, buttons, labels) follow the language."""
    doc = load("cv.json")
    try:
        observations = load("observations.json")
    except (OSError, ValueError):
        observations = {}
    ui = world_ui({l: {} for l in ("en", "da")})
    for lang in ("en", "da"):
        cvm = menu_item(entry, lang, "cv", "CV")
        lab = menu_item(entry, lang, "blog", "Labdiary" if lang == "en" else "Labdagbog")
        cv = cv_page.build(doc, posts, observations, lang, POST[lang], lab["name"])
        description = (doc.get("tagline") or "") + (" — " + doc["intro"][:120].rsplit(" ", 1)[0] + "…" if doc.get("intro") else "")
        meta = {"title": "CV — Pieter Shiffler Carpentier", "description": description, "ogDescription": description,
                "canonical": site_url(CV[lang]), "alternates": [{"hreflang": l, "href": site_url(CV[l])} for l in ("en", "da")]}
        render_world_page(
            env, "cv.html.j2", CV, lang,
            ui=ui[lang], meta=meta, jsonld=None, v=versions, world_class="scrolls cv-world",
            world_data={"page": lang, "ui": ui}, rune=cvm["rune"] or "ᛘ", cv=cv,
            email=(content[lang].get("contact") or {}).get("email") or "", post_href=POST[lang],
            data={"ui": {"countAll": cv["ui"]["countAll"], "countSome": cv["ui"]["countSome"]}, "counts": cv["counts"]},
        )


CARD = {"en": "card", "da": "card.da"}
CARD_UI = {
    "en": {"lead": "Indoor microbiology · mould · mycology", "save": "Save contact", "email": "Email",
           "site": "The website",
           "showQr": "Show QR code", "close": "Close", "qrHint": "Scan to open this card",
           "description": "Digital business card: contact details and CV.", "whatsapp": "WhatsApp",
           "owner": "Share this time · only you see this", "phone": "Your phone number (stays on this phone)",
           "pick": {"p": "Phone", "w": "WhatsApp", "e": "Email", "l": "LinkedIn"},
           "showShare": "Show QR with this", "sendLink": "Send as a link", "copied": "Link copied.",
           "needPhone": "Type your phone number first.", "sharing": "This code shares: ", "nothing": "name and photo only"},
    "da": {"lead": "Indeklima · skimmelsvamp · mykologi", "save": "Gem kontakt", "email": "E-mail",
           "site": "Hjemmesiden",
           "showQr": "Vis QR-kode", "close": "Luk", "qrHint": "Scan for at åbne kortet",
           "description": "Digitalt visitkort: kontakt og CV.", "whatsapp": "WhatsApp",
           "owner": "Del denne gang · kun du ser dette", "phone": "Dit telefonnummer (bliver på denne telefon)",
           "pick": {"p": "Telefon", "w": "WhatsApp", "e": "E-mail", "l": "LinkedIn"},
           "showShare": "Vis QR med dette", "sendLink": "Send som link", "copied": "Link kopieret.",
           "needPhone": "Skriv dit telefonnummer først.", "sharing": "Koden deler: ", "nothing": "kun navn og foto"},
}


def vcard_escape(s):
    return s.replace("\\", "\\\\").replace(",", "\\,").replace(";", "\\;").replace("\n", "\\n")


def card_pages(entry, lang):
    """The card links only to the new world pages that have content (names and runes from the circle)."""
    pages = [("photography", PHOTOGRAPHY, "Photography"), ("bioinformatics", BIOINFO, "Workshop"),
             ("fieldlog", FIELDLOG, "Field log"), ("blog", BLOG, "Labdiary"), ("cv", CV, "CV")]
    return [dict(menu_item(entry, lang, start, fallback), href=hrefs[lang]) for start, hrefs, fallback in pages]


def vcard_fold(line):
    """vCard lines longer than 75 characters continue on the next line after a space (RFC 2425)."""
    out = [line[:75]]
    for i in range(75, len(line), 74):
        out.append(" " + line[i:i + 74])
    return "\r\n".join(out)


def card_photo(cv):
    """The CV portrait, shrunk to a small square JPEG for the vCard (base64), or "" when there is none
    or Pillow isn't installed. Also written to assets/card/photo.jpg, which the card uses when it builds
    a contact on the visitor's phone for a personal share link."""
    src = (cv.get("portrait") or "").lstrip("/")
    if not src or not (ROOT / src).exists():
        return ""
    try:
        from PIL import Image, ImageOps
    except ImportError:
        print("card.vcf: Pillow not installed, so no photo")
        return ""
    import base64
    import io
    im = ImageOps.exif_transpose(Image.open(ROOT / src)).convert("RGB")
    side = min(im.size)  # a centred square, as phones show it round
    im = im.crop(((im.width - side) // 2, (im.height - side) // 2, (im.width + side) // 2, (im.height + side) // 2))
    im = im.resize((400, 400), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=82, optimize=True, progressive=False)
    out = ROOT / "assets" / "card" / "photo.jpg"
    if not out.exists() or out.read_bytes() != buf.getvalue():
        out.write_bytes(buf.getvalue())
    return base64.b64encode(buf.getvalue()).decode("ascii")


def whatsapp_link(phone):
    digits = re.sub(r"\D", "", phone)
    return "https://wa.me/" + digits if digits else ""


def render_card(env, content, entry, versions):
    """card.html / card.da.html + card.vcf: the digital business card the QR code points to
    (assets/card/qr.svg encodes https://shiffler.dk/card; older printed codes with
    https://ndrshfflr.github.io/card or https://me.alkemisten.dk/card redirect here). Name and title come from the
    entry page, email and socials from the contact section, the photo from the CV portrait, so the
    card follows the site. The phone number (with a WhatsApp link) is only on the public card while
    "Share phone & WhatsApp on the business card" is on in /admin. For one person at a time, the owner
    picks what to share on the card itself (signed in) and shows a QR code for a personal link
    (card#s=…); the number for that lives only on the owner's phone and in that link."""
    name = entry["en"].get("name") or "Pieter Shiffler Carpentier"
    contact = content["en"].get("contact") or {}
    email = contact.get("email") or ""
    socials = contact.get("socials") or []
    phone = (contact.get("phone") or "").strip() if contact.get("shareOnCard") else ""
    whatsapp = whatsapp_link(phone) if phone else ""
    parts = name.split()
    lines = ["BEGIN:VCARD", "VERSION:3.0",
             "N:" + vcard_escape(" ".join(parts[1:])) + ";" + vcard_escape(parts[0]) + ";;;",
             "FN:" + vcard_escape(name),
             "TITLE:" + vcard_escape(entry["en"].get("title") or ""),
             "URL:" + SITE_URL]
    if email:
        lines.append("EMAIL;TYPE=INTERNET:" + email)
    if phone:
        lines.append("TEL;TYPE=CELL:" + re.sub(r"[^\d+]", "", phone))
        lines.append("X-SOCIALPROFILE;TYPE=whatsapp:" + whatsapp)
    for s in socials:
        lines.append("X-SOCIALPROFILE;TYPE=" + vcard_escape(s.get("label", "").lower()) + ":" + s.get("url", ""))
    photo = card_photo(load("cv.json"))
    if photo:
        lines.append("PHOTO;ENCODING=b;TYPE=JPEG:" + photo)
    lines += ["NOTE:" + vcard_escape(CARD_UI["en"]["lead"]), "END:VCARD"]
    (ROOT / "card.vcf").write_text("\r\n".join(vcard_fold(l) for l in lines) + "\r\n", encoding="utf-8")
    print("wrote card.vcf")
    qr = (ROOT / "assets" / "card" / "qr.svg").read_text(encoding="utf-8")
    for lang in ("en", "da"):
        other = "da" if lang == "en" else "en"
        html = env.get_template("card.html.j2").render(
            lang=lang, ui=CARD_UI[lang], name=name, title=entry[lang].get("title") or "", email=email,
            phone=phone, whatsapp=whatsapp, socials=socials, qr_svg=qr, edit=edit_backend(), card_json={
                "name": name, "first": parts[0], "last": " ".join(parts[1:]), "title": entry["en"].get("title") or "",
                "note": CARD_UI["en"]["lead"], "email": email, "socials": socials, "site": SITE_URL,
                "photo": "assets/card/photo.jpg" if photo else ""}, site_url=SITE_URL, site_host=SITE_HOST, self_href=CARD[lang], other_href=CARD[other],
            entry_href=ENTRY[lang], pages=card_pages(entry, lang),
            year=datetime.date.today().year)
        (ROOT / page_file(CARD[lang])).write_text(html, encoding="utf-8")
        print("wrote", page_file(CARD[lang]))


def render_entry(env, content, entry, versions):
    """index.html and da.html: the stone circle of portals."""
    count = len(entry["en"]["portals"])
    ring = []
    for i in range(count):  # the ring as it stands before assets/entry.js takes over
        phi = i * 360 / count
        c = math.cos(math.radians(phi))
        ring.append({"t": f"rotateY({phi:g}deg) translateZ(var(--r)) rotateY({-phi:g}deg)",
                     "o": f"{0.3 + 0.7 * (c + 1) / 2:.3f}", "lo": f"{max(0.0, c):.3f}"})
    # the row of runes under the circle, laid out as the circle looks at the start: the front
    # portal in the middle, its neighbours either side, the ones at the back on the ends
    dot_order = [off % count for off in range(-((count - 1) // 2), count // 2 + 1)]
    for lang in ("en", "da"):
        alternates = [
            {"hreflang": "en", "href": SITE_URL},
            {"hreflang": "da", "href": site_url(ENTRY["da"])},
            {"hreflang": "x-default", "href": SITE_URL},
        ]
        meta = dict(ENTRY_META[lang], canonical=site_url(ENTRY[lang]), alternates=alternates)
        ui = world_ui(ENTRY_UI)
        render_world_page(
            env, "entry.html.j2", ENTRY, lang,
            e=entry[lang], ui=ui[lang], meta=meta, jsonld=jsonld(content[lang], lang), ring=ring, dot_order=dot_order, v=versions,
            world_data={"page": lang, "ui": ui}, data={"content": entry}, world_class="circle",
        )


# Addresses of the site before the stone circle. Each keeps a tiny page that sends
# visitors on, so old links and bookmarks still land somewhere (GitHub Pages has no
# real redirects). out file: where it goes.
REDIRECTS = {
    "classic.html": ENTRY["en"], "classic.da.html": ENTRY["da"],
    "bioinformatics.html": BIOINFO["en"], "bioinformatics.da.html": BIOINFO["da"],  # renamed to the Workshop
    "fungi.html": ENTRY["en"], "fungi.da.html": ENTRY["da"],
    "terrarium.html": ENTRY["en"], "terrarium.da.html": ENTRY["da"],
    "exploration.html": ENTRY["en"], "exploration.da.html": ENTRY["da"],
    "page.html": ENTRY["en"], "page.da.html": ENTRY["da"],  # the CV lived at page.html?slug=cv
}


def render_redirects():
    for out, to in REDIRECTS.items():
        lang = "da" if ".da." in out or to == ENTRY["da"] else "en"
        cv = CV[lang]
        html = f"""<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<title>Pieter Shiffler Carpentier</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="{site_url(to)}">
<meta http-equiv="refresh" content="0; url={to}">
<script>location.replace(/[?&]slug=cv(&|$)/.test(location.search) ? "{cv}" : "{to}");</script>
</head>
<body><p><a href="{to}">{SITE_HOST}</a></p></body>
</html>
"""
        (ROOT / out).write_text(html, encoding="utf-8")
        print("wrote", out, "→", to)


def main():
    env = Environment(loader=FileSystemLoader(ROOT / "src" / "templates"), autoescape=select_autoescape(["j2", "html"]),
                      trim_blocks=False, lstrip_blocks=False)
    content = {"en": load("home.json"), "da": load("home.da.json")}
    versions = {"md": asset_version("assets/markdown.js"),
                "fieldlog": asset_version("assets/fieldlog.js"), "fieldlogcss": asset_version("assets/fieldlog.css"),
                "worldcss": asset_version("assets/world.css"), "worldjs": asset_version("assets/world.js"),
                "entrycss": asset_version("assets/entry.css"), "entryjs": asset_version("assets/entry.js"),
                "photoscss": asset_version("assets/photos.css"), "photosjs": asset_version("assets/photos.js"), "photosmorejs": asset_version("assets/photos-more.js"),
                "uploadcss": asset_version("assets/upload.css"), "uploadjs": asset_version("assets/upload.js"),
                "editcorejs": asset_version("assets/edit-core.js"),
                "photoseditjs": asset_version("assets/photos-edit.js"), "photoseditcss": asset_version("assets/photos-edit.css"),
                "pagescss": asset_version("assets/pages.css"), "pagesjs": asset_version("assets/pages.js"),
                "skycss": asset_version("assets/sky.css"), "skyjs": asset_version("assets/sky.js"),
                "cvcss": asset_version("assets/cv.css"), "cvjs": asset_version("assets/cv.js")}
    posts = load_posts()
    entry = {"en": load("entry.json"), "da": load("entry.da.json")}
    for doc in entry.values():  # portal and menu links as clean addresses, whatever the CMS holds
        for item in doc.get("portals", []) + doc.get("menu", []):
            if item.get("link"):
                item["link"] = clean_link(item["link"])
    render_entry(env, content, entry, versions)
    render_photography(env, entry, load("gallery.json"), posts, versions)
    render_upload(env, posts, versions)
    render_fieldlog(env, content, posts, versions)
    render_pages(env, content, entry, posts, versions)
    render_sky(env, versions)
    render_cv(env, content, entry, posts, versions)
    render_card(env, content, entry, versions)

    render_redirects()

    # sitemap
    urls = [h[l] for h in (ENTRY, PHOTOGRAPHY, BIOINFO, BLOG, FIELDLOG, CV) for l in ("en", "da")]
    today = datetime.date.today().isoformat()
    sm = ['<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    urls += [POST["en"] + "?slug=" + p["slug"] for p in posts]
    for u in urls:
        sm.append(f"  <url>\n    <loc>{site_url(u).replace('&', '&amp;')}</loc>\n    <lastmod>{today}</lastmod>\n  </url>")
    sm.append("</urlset>")
    (ROOT / "sitemap.xml").write_text("\n".join(sm) + "\n", encoding="utf-8")
    print("wrote sitemap.xml")
    (ROOT / "robots.txt").write_text(
        "User-agent: *\nAllow: /\nDisallow: /upload\n\nSitemap: " + SITE_URL + "sitemap.xml\n", encoding="utf-8")
    print("wrote robots.txt")


if __name__ == "__main__":
    main()
