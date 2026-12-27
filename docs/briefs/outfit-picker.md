---
status: agreed # draft | agreed
agreed-date: 2026-12-27
---

# outfit-picker: one outfit you already like, chosen for today

Agreed with Sam as a [doc](https://claude.ai/artifact/3u1kt9vvKBf8vMXMgjkMUD); this is the repo's copy.

## Goal

Take the decision out of getting dressed. You save outfits you like as photos, and each morning the app picks one that suits the day.

## Who it is for

Sam first, for about a month, then anyone. It is a free personal project.

## Success looks like

After a month, Sam uses it most mornings and chooses in under a minute.

## In

- Save an outfit from the camera or from old photos.
- Tag it with two taps: occasion, then warm, mild or cold.
- One suggestion at a time: "Wear it" or "Show another".
- Edit or delete an outfit.
- Save and restore a backup file.

## Out

Single clothing items, new combinations, AI, accounts, online photo storage, social features, payments and app stores.

## How it works

1. Open the app from the home screen and tap today's occasion.
2. It checks the weather and shows the matching outfit worn longest ago.
3. "Wear it" records the date and rests that outfit for a week. "Show another" moves to the next match.

When things go wrong:

- No weather or location: you tap warm, mild or cold yourself.
- No outfit matches: it offers the closest one and says why.
- Lost phone or cleared browser data: outfits come back only from a backup file, so the app reminds you to save one.

Limits:

- [Browsers can delete a site's saved data](https://developer.mozilla.org/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) when a phone runs low on space. The app asks for protected storage, but the browser can refuse.
- [Open-Meteo](https://open-meteo.com/en/terms) weather is free for non-commercial apps, under 10,000 calls a day. Ads or subscriptions would end that.
- Photos stay on the phone. An approximate location goes to the weather service.

## Decisions

- **Whole outfits, not single items:** useful from the first photo. It only repeats what you have worn.
- **One suggestion, not a gallery:** a gallery brings the decision back.
- **Weather, occasion and last worn:** they rule out most bad picks.
- **Photos stay on each phone:** no accounts, and nobody else's photos to protect.
- **Old photos can be added:** suggestions can start on day one.
- **Rest worn outfits, no laundry tracking:** nothing to keep up to date.
- **Web app on Android first:** no Play Store needed.

## Assumptions

Accepted with the brief, and easy to change later:

- Build it now, without trying Fits first.
- Occasions start as work, casual, going out and exercise.
- An outfit rests for seven days.
- iPhones get tested before the public release, not in the first version.
- It uses the same TypeScript and Cloudflare setup as Sam's Chin Up project.
- The name is undecided. "OOTD" is best avoided because another app uses it.

## Specs to write

1. `first-outfit`: save, tag and suggest, the smallest useful version.
2. Weather, backup and restore, edit and delete.
3. Before the public release: name, iPhone test, privacy page.
