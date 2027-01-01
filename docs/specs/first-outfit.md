---
status: implemented # draft | approved | implemented | superseded
phase: product # harness | product
packages: [web]
evidence-date: 2026-12-27 # the day the sources were read
---

# first-outfit: save outfits as photos and get one suggestion a day

## Problem

Getting dressed takes a decision every morning, even when you already own outfits you like. Sam wants to open one page on the phone, see one outfit that suits today, and stop thinking about it. Nothing exists yet, so this spec covers saving outfits and suggesting one.

## Scope

**In:**

- The web app package, `packages/web`: TypeScript, built with Vite into static files.
- Saving an outfit: a new photo or an old one, plus an occasion and a warmth.
- One suggestion at a time, with "Wear it" and "Show another".
- Today's weather, with a manual choice when it is missing.
- Opening from the home screen, also without a connection.
- An unlisted address for Sam's own use.

**Out:** (each item says where it goes instead)

- Backup file, restore, and the reminder to save one → `outfit-backup`, the next spec. It ships before Sam's month of daily use starts.
- Editing or deleting an outfit, and browsing all of them → `outfit-backup`.
- The final name, the look, iPhone testing and a privacy page → a launch spec.
- Single clothing items, AI, accounts and online photo storage → not planned (`docs/briefs/outfit-picker.md`).

## Behaviour

**Saving**

- "Take a photo" opens the camera. "Choose photos" opens the phone's photos and accepts several at once.
- Each photo needs two taps: occasion (Work, Casual, Going out, Exercise), then warmth (Warm, Mild, Cold). The second tap saves it. There is no Save button.
- A photo from the camera counts as worn today. A chosen photo counts as not worn yet.
- Photos are stored on the phone at no more than 1,600 pixels on the long side, upright. Photo details such as where it was taken are not kept.
- A photo that can't be read or stored says so and names the reason. The other photos still save.

**Suggesting**

- You tap an occasion. The warmth comes from today's weather, and you can change it with one tap.
- An outfit matches when its occasion and warmth are both the chosen ones.
- A worn outfit rests: it is not suggested until 7 calendar days after the day it was worn.
- Order: outfits not worn yet first, oldest saved first, then the one worn longest ago.
- "Wear it" records today and shows "Enjoy your day" with an Undo. "Show another" goes to the next match and changes nothing.
- If nothing matches, the app offers the closest outfit and says why: no match is free, or none was ever saved (order: see Decisions). After the last one it says "That's all of them" with "Start again".

**Weather**

- The app asks for location when you first tap "Use my location", never on opening. It rounds the position to one decimal place, about 11 km, before sending it.
- It asks Open-Meteo for today's highest "feels like" temperature and turns it into Warm, Mild or Cold.
- With no permission, no connection, an error, or no answer in 5 seconds, it asks "How warm is it today?" with the three buttons.
- The page credits "Weather data by Open-Meteo.com" with a link, as their licence asks.

**Privacy**

- Photos, tags and dates stay in the browser's storage on the phone. The only outside request is the weather one, and a security header (`connect-src`) blocks any other.
- The address is unlisted: a `noindex` header, and nothing links to it. It shows an empty app to anyone else who opens it, because outfits are only on Sam's phone.

## Acceptance criteria

- **AC-1:** Given a chosen photo, when Work and then Cold are tapped, then one outfit is stored with that photo, `work`, `cold` and no worn date; given a camera photo, then its worn date is today; given only the occasion is tapped, then nothing is stored. — `packages/web/test/save.test.ts`
- **AC-2:** Given two stored outfits, when the store is closed and opened again, then both come back with the same photo bytes, tags and dates. — `packages/web/test/store.test.ts`
- **AC-3:** Given outfits for work and cold, work and warm, and casual and cold, when Work and Cold are chosen, then only the first is suggested. — `packages/web/test/pick.test.ts`
- **AC-4:** Given two matching outfits, when "Show another" is tapped, then the second shows and no date changes; when "Wear it" is tapped, then that outfit's worn date is today; when Undo is tapped, then its earlier date is back. — `packages/web/test/suggest-page.test.ts`
- **AC-5 (live procedure):** Given slice 1 is published, when Sam opens the address in Chrome on an Android phone, saves one camera photo and one old photo, closes the browser and opens it again, then the old photo's outfit is suggested for its tags. — results recorded below.
- **AC-6:** Given an outfit worn on 1 March, when today is 7 March, then it rests; when today is 8 March, then it can be suggested, also across a clock change; given one unworn outfit and two worn 10 and 20 days ago, then the order is unworn, 20, 10. — `packages/web/test/pick.test.ts`
- **AC-7:** Given no match, when a suggestion is asked for, then the closest outfit shows with its reason, in the order set in Decisions, and an outfit two warmth steps away is never offered. — `packages/web/test/pick.test.ts`
- **AC-8:** Given no outfits for the occasion, then the page says so and offers "Take a photo" and "Choose photos"; given the last match was passed over, then it reads "That's all of them", and "Start again" shows the first one. — `packages/web/test/suggest-page.test.ts`
- **AC-9:** Given today's highest "feels like" temperature, when it is turned into a warmth, then the values on each side of both limits in Decisions give Cold, Mild, Mild and Warm; given a missing value or one that is not a number, then it gives no warmth. — `packages/web/test/weather.test.ts`
- **AC-10:** Given the position 52.5237, 13.4142, when the weather is asked for, then the request holds 52.5 and 13.4 and no longer number; given the published headers, then `connect-src` allows only the app itself and `https://api.open-meteo.com`. — `packages/web/test/weather.test.ts`
- **AC-11:** Given location refused, no connection, a 400 answer, or no answer in 5 seconds, when a suggestion is asked for, then "How warm is it today?" shows with three buttons, and a tap on one leads to a suggestion; given the page has just opened for the first time, then location has not been asked for. — `packages/web/test/weather.test.ts`
- **AC-12 (live procedure):** Given slice 3 is published, when Sam taps "Use my location" and allows it, then the page shows today's temperature, a warmth that fits it, and the Open-Meteo credit. — results recorded below.
- **AC-13:** Given three chosen photos, when each gets its two taps, then three outfits are stored, and the page counts "1 of 3" to "3 of 3"; given the page is closed after the first, then that one is kept. — `packages/web/test/save.test.ts`
- **AC-14:** Given a 4000 × 3000 photo, when its stored size is worked out, then it is 1600 × 1200; given an 800 × 600 photo, then it is unchanged. — `packages/web/test/photo.test.ts`
- **AC-15:** Given three chosen photos of which the second can't be read, then the page says so and the other two save; given the phone's storage is full, then the page says "Your phone is out of space" and earlier outfits are unchanged. — `packages/web/test/save.test.ts`
- **AC-16:** Given the build, when its files are read, then there is a web app manifest with a name, icons of 192 and 512 pixels and `standalone` display, and the service worker keeps every built file for use without a connection. — `packages/web/test/install.test.ts`
- **AC-17:** Given the first outfit is saved, then the app asks the browser to protect its storage, once and not on opening; given the browser refuses, then saving still works. — `packages/web/test/install.test.ts`
- **AC-18 (live procedure):** Given slice 5 is published, when Sam adds the app to the home screen, turns on airplane mode and opens it from the icon, then it opens full screen, asks how warm it is, and suggests a saved outfit. — results recorded below.
- **AC-19:** Given a Mild Work outfit, a Cold Casual one and no Cold Work one, when Work and Cold are chosen, then the Mild one shows with "You haven't saved a Cold outfit for Work yet. This one is for Mild."; given a Cold Work outfit that rests, then the reason still says that none is free today. — `packages/web/test/pick.test.ts`
- **AC-20:** Given saving fails after "Wear it" is tapped, then "Couldn't save what you wore" shows above the photo, also when another button was tapped meanwhile, and that button's answer stays; given Undo fails, then "Couldn't undo" shows in the same way. — `packages/web/test/suggest-page.test.ts`
- **AC-21:** Given the page says there is nothing for the chosen tags, when a photo is saved, then that message is gone and the occasion stays chosen; given a suggestion shows, then it stays. — `packages/web/test/suggest-page.test.ts`, `packages/web/test/main.test.ts`
- **AC-22:** Given the browser was asked to protect the storage before the app was installed, when the app is opened from the home screen, then it is asked once more, and never again; given nothing was saved yet, then it is asked only after the first save. This adds one request to AC-17. — `packages/web/test/install.test.ts`, `packages/web/test/main.test.ts`

## Slices

| #   | ACs                          | What ships                                                                                           | Est. core lines |
| --- | ---------------------------- | ---------------------------------------------------------------------------------------------------- | --------------- |
| 1   | AC-1, AC-2, AC-3, AC-4, AC-5 | Walking skeleton: save one outfit, tap occasion and warmth, get a suggestion, live at Sam's address. | 390             |
| 2   | AC-6, AC-7, AC-8             | Worn outfits rest for a week, and there is always a helpful answer when nothing matches.             | 200             |
| 3   | AC-9, AC-10, AC-11, AC-12    | The warmth comes from today's weather.                                                               | 230             |
| 4   | AC-13, AC-14, AC-15          | Many old photos in one go, stored at a sensible size.                                                | 230             |
| 5   | AC-16, AC-17, AC-18          | Opens from the home screen, also without a connection.                                               | 190             |
| 6   | AC-19, AC-20, AC-21, AC-22   | Clearer messages, and a second request to protect the outfits once the app is installed.             | 290             |

## Open questions

None open.

## Decisions

Product-owner decisions, dated.

- 2026-12-27, from the agreed brief: whole outfits only; one suggestion at a time; chosen by weather, occasion and last worn; photos stay on the phone; old photos can be added; worn outfits rest instead of laundry tracking; web app, Android first; Sam alone uses it first.
- 2026-12-27, assumptions Sam accepted with the brief: the occasions are work, casual, going out and exercise; the rest is seven days; iPhones wait for the public release; the stack is Chin Up's (TypeScript, Vite, Cloudflare).
- 2026-12-27: spec approved by Sam, with the defaults for all three open questions. No data, guide or survey behind them; they are judgment. Approval covers the five slice pull requests and publishing test builds through Sam's Cloudflare connection. Sam merges.
  - Address: `outfits-test.samuelbush.me`, unlisted. One Worker, `outfits-test`, and one DNS name; nothing else changes in Cloudflare.
  - Warmth, from today's highest "feels like" temperature: Cold below 10 °C (50 °F), Warm from 21 °C (70 °F), Mild between.
  - Nothing matches: first the same occasion one warmth step away, then a resting outfit that matches.
- 2026-12-27: Sam asked for vertical slices and for agents to queue their own pull requests in the merge queue. This replaces "Sam merges" above.
- 2027-01-01: Sam answered "Yes all" to a list of seven follow-ups. Four of them are slice 6 here: say when no outfit was ever saved, say when "Wear it" fails, clear the "Nothing saved" message after a save, and ask again to protect the outfits after installing. The exact wording, and asking at the first opening from the home screen, are the agent's judgment.

## Dependencies

- Brief: [outfit-picker](../briefs/outfit-picker.md).
- Weather: [Open-Meteo's forecast](https://open-meteo.com/en/docs), daily `apparent_temperature_max`. [Its terms](https://open-meteo.com/en/terms) allow free use for non-commercial apps, under 10,000 calls a day, ask for attribution (CC BY 4.0), and say its logs can hold coordinates for up to 90 days. A browser page may call it directly: proven by AC-12.
- Camera: [`capture` on a file input](https://developer.mozilla.org/en-US/docs/Web/HTML/Attributes/capture).
- Protected storage: [Chrome decides by itself](https://web.dev/articles/persistent-storage), partly by whether the app is installed, and may refuse.
- Publishing: Sam's Cloudflare connection, with access to `samuelbush.me`.

## Live procedure results

Filled in after merge for any live-procedure criterion: date, command, result, link.

- **AC-5 (reported 2026-12-28):** passed, on Sam's phone at `outfits-test.samuelbush.me`. Sam was given the four steps on 2026-12-27 and reported "all worked correctly".
- **AC-12 (reported 2026-12-29):** passed, on Sam's phone at the same address. Sam was asked to tap an occasion and "Use my location", and whether today's temperature shows with a warmth already picked. Reported: "Yes weather is correct". Not said separately: that the Open-Meteo credit shows. The page always shows it with the temperature (`suggest-page.ts`), and an AC-11 test checks the link.
- **AC-18 (reported 2026-12-28):** passed, on Sam's phone at the same address, with slice 5 published. Sam was asked to save an outfit, add the app to the home screen, turn on airplane mode and open it from the icon. Reported: "added to home screen" and "worked offline". Not said separately: that it opened full screen.
