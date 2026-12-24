### Please note that open-source maintenance is not my main focus at the moment.

I will not be investing significant effort in the very near future to review and address issues on this repository. However I do want my software to be useable!

If you have an issue that must be resolved for your work, please open a pull request to fix it, and send me a direct email to make sure that I see it. I ignore most messages from GitHub these days.

I'm also happy to help out if you have a question about how to use the library.

My email can be found [at the top of this commit](https://github.com/benwiley4000/cassette/commit/d1a828ac146f357adec963ccfaad56a48155b8b6.patch).

Keep in mind that I have a full-time job and a personal life as well as other hobbies that have taken priority over open source, so I might not respond immediately. But don't hesitate to follow up after a few days if you think I've missed your email.

# youtube-vtt

Extract and save [WebVTT (.vtt)](https://en.wikipedia.org/wiki/WebVTT) closed caption files from YouTube videos.

YouTube videos don't use a standard closed caption format so this script parses that format and converts it into the WebVTT format. The exported caption files can be used to display native captions in any browser supporting the HTML video element.

## How to use

### Command line

Requires Node.js 22.12 or later and an installed Chrome, Chromium or Edge. The browser runs in the background with no window.

```console
npm install -g github:TexasFella/youtube-vtt#fix-transcript-capture
youtube-vtt "https://www.youtube.com/watch?v=XXXXXXXXXXX"
```

The `.vtt` file is saved in a `downloads` directory under the current path.

| Option | Effect |
| --- | --- |
| `--json` | Prints the title, channel, dates, caption tracks and transcript rows as JSON and saves no file |
| `--wait 60000` | Sets the longest wait for the transcript in milliseconds (default 30000) |
| `--chrome <path>` | Uses a specific browser executable (`CHROME_PATH` also works) |
| `--debug` | Shows the browser window and leaves it open |

### Browser console

Open a YouTube video, paste the contents of `save-vtt-files.js` into the JavaScript console, then run `saveVttFiles();`.

## How it works

YouTube's caption links return empty files as of December 2026. This fork opens the transcript panel on the video page and reads its rows. Timestamps are whole seconds, and the panel shows one language, chosen by YouTube. The `--translation` and `--concurrent` options depended on the old links and have been removed.

## FAQ

### Can I use this to get captions from a YouTube live stream?

If the live stream will eventually complete (e.g. a live stream of an event that lasts for a few hours), and you're able to wait, then the commands above will work for that recording once it has completed.

However, if you need to get captions from a live stream in progress, you can't yet use `youtube-vtt` or `saveVttFiles()`. I do have experimental code that will work to get captions for a live stream, which can be [found here](https://github.com/benwiley4000/youtube-vtt/issues/1#issuecomment-705081967). I'm still trying to figure out the best way to integrate this with the main code base, so let me know if you have any suggestions. I'm still wondering what the main use case for consuming captions from a live stream would be.
