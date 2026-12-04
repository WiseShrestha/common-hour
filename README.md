# Common Hour

I built Common Hour with Codex to stop converting people’s availability by hand for Discord calls. Each person enters up to three local windows from a shared link. I paste the returned links together, see who can make each time, and copy a message that tells everyone when the call starts in their own time and how long until it begins.

![Copying a meeting option, pasting its message, and rendering a local preview of Discord timestamp formatting](media/discord-demo.gif)

[Explore the sample meeting](https://common-hour-swoc-7ad4.vercel.app/#demo) to compare four replies across London, Seoul, Kathmandu and New York. Every suggestion shows the start in each person’s local date and time.

## Try it

- **Share an invite.** Create a meeting and post its link in Discord. Use **Enter my hours** to add yourself.
- **Send your hours.** Enter a display name and up to three local availability windows. Use **Change** to pick a different time zone, then send your response link back.
- **Import replies.** Paste the whole Discord conversation. Common Hour pulls out links for your meeting and keeps the newest reply for each name. Use distinct display names.
- **Pick a time.** Set the meeting length and mark anyone who must attend. Compare full and partial matches, then use **Copy for Discord** to share the earliest start in your chosen range.

## How it works

- **Storage.** The **Meetings** link reopens meetings in the browser where you created them. Use **Copy backup link** to move a meeting to another device.
- **Privacy.** Anyone with a response link can read it. Reply links are unsigned, so use them with groups you trust.
- **Scheduling.** Starts are on a 15-minute UTC grid. Common Hour applies each participant’s time zone rules for the selected date. For overnight availability, select **Ends the next day**.
- **Discord preview.** The GIF shows a local preview of the date and countdown that Discord renders for each reader.

## Run locally

- **Serve.** Run `python3 -m http.server 8000` and open [localhost:8000](http://localhost:8000).
- **Test.** Run `node --test core.test.mjs`.
- **Deploy.** Publish the static files to GitHub Pages or Vercel. No build, backend, bot, or API keys are required.

[MIT license](LICENSE) · [Codex workspace test output](media/codex-test-run.png) · [Discord timestamp formatting](https://docs.discord.com/developers/reference#message-formatting)
