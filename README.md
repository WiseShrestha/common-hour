# Common Hour

I built Common Hour with Codex to stop converting people’s availability by hand for Discord calls. Each person enters up to three local windows from a shared link. I paste the returned links together, see who can make each time, and copy a message that tells everyone when the call starts in their own time and how long until it begins.

![Copying a meeting option, pasting its message, and rendering a local preview of Discord timestamp formatting](media/discord-demo.gif)

[Explore the sample meeting](https://common-hour-swoc-7ad4.vercel.app/#demo) to compare four replies across London, Seoul, Kathmandu and New York. Every suggestion shows the start in each person’s local date and time.

## Try it

1. Create a meeting, then copy its invite link into Discord. Choose **Enter my hours** to add yourself directly. The **Meetings** link reopens meetings saved in this browser.
2. Open the invite, enter a display name and one to three dated availability windows, and send the response link to the organizer. The browser suggests the time zone. Use **Change** to search for another IANA zone. Enter a later local date if the event falls on the next day for you.
3. In the original organizer tab, paste the whole Discord conversation. Common Hour extracts replies for this meeting and keeps the newest submission for each display name, ignoring differences in case and surrounding spaces. When older links have no timestamp, the last pasted reply wins between them. Use distinct display names for different people.
4. Choose a meeting length from 30 minutes to two hours (default one hour). Mark required participants in the roster. Choose a full overlap or the best partial match that includes everyone required. Each partial lists who would miss it. Consecutive starts with the same attendees appear as one range. The timeline and Discord preview identify the earliest start. Counts refer to people who responded. **Copy for Discord** produces a message like `SWoC community call · <t:1796893200:F> (<t:1796893200:R>) · 60 min`.

Reply links are unsigned, so anyone with the invite could reply under someone else’s name. Common Hour is intended for trusted Discord groups.

The GIF uses a local timestamp preview. The organizer state lives in the creating browser. A static invite cannot synchronize independent browsers by itself, so participants return links. Link fragments carry the submitted details. Anyone you share a response with can read it.

## Run and verify

Serve this directory with `python3 -m http.server 8000` and open localhost:8000. Run the scheduling checks with `node --test core.test.mjs`. Deploy these files unchanged to GitHub Pages or Vercel. No build, backend, bot, or API keys are required.

The 15-minute start grid is anchored in UTC, which aligns with present-day offsets including Asia/Kolkata (+05:30) and Asia/Kathmandu (+05:45). Use IANA zone rules for the submitted date. A meeting ending exactly at closing time fits. For an earlier end, select **Ends the next day**. Adjacent windows can cover a longer call, and overlapping windows count once per person. Equal endpoints require clarification.

[Codex workspace test output](media/codex-test-run.png) · [Discord timestamp formatting](https://docs.discord.com/developers/reference#message-formatting)
