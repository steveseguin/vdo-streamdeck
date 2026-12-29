# Set Up VDO.Ninja on Stream Deck

Control your mic, guests, Live Studio scenes, and Mixer layouts from Stream Deck. Keep VDO.Ninja open in your browser while you work in OBS or another app.

**[① Install](#install) → [② Connect](#connect-your-page) → [③ Add a button](#add-controls)**

Already connected? Jump to [Live Studio](#live-studio), [Mixer layouts](#mixer-slots-and-layouts), [guest controls](#choose-a-guest), or [troubleshooting](#troubleshooting).

<a id="install"></a>

## ① Install the plugin

You need **Stream Deck 6.9+**, Stream Deck hardware or **Stream Deck Mobile**, and a browser such as Chrome or Edge.

1. **[Download the latest plugin](https://github.com/steveseguin/vdo-streamdeck/releases/latest).**
2. Under **Assets**, choose **ninja.vdo.streamdeck.streamDeckPlugin**.
3. Double-click the downloaded file and choose **Install**.

The plugin is in beta, so install it from that download rather than the Elgato Marketplace. You do not need Node.js or Companion.

---

<a id="connect-your-page"></a>

## ② Connect your page

In the Stream Deck app, find **VDO.Ninja** in the action list. Drag **Connection Status** onto an empty key, then select that key to show its settings below.

### Create your connection key

Click **Generate secure key**.

<img src="assets/guide-create-key.png" width="420" alt="Connection settings: click the green Generate secure key button below the Connection key or VDO.Ninja link field.">

🔒 **Keep the key private.** It allows remote control of your page. The generated link and QR code contain it too.

### Open your room

Under **Page to control**, choose your page and enter your **Room name**.

- For the web Studio, choose **Live Studio** and click **Open Live Studio**.
- For Mixer, choose **Director mixer room** and click **Open VDO.Ninja**.

<img src="assets/guide-open-mixer.png" width="420" alt="Page settings: Director mixer room is selected, the example room is my-interview, and the Open VDO.Ninja button is below the hidden page link.">

Already have a page open? Use [an existing page](#use-an-existing-page-or-a-camera) to keep its options.

### Check the connection

Keep the browser tab open. The status at the top of the settings panel updates automatically. Click **Test connection** to check again.

The Connection Status key turns green when the page answers. Look for **Live Studio answered** to confirm the plugin can control Studio scenes.

All VDO.Ninja buttons and dials share this connection, including those on other Stream Deck profiles. You only need to set it up once.

To change the controlled page, close the old tab, open the new generated link, and test again. Changing the room field alone does not switch the browser tab.

---

<a id="add-controls"></a>

## ③ Add a button

Drag a VDO.Ninja action onto another empty key. Select it and choose what it should do. It uses the connection you just set up.

**Example: a microphone button for the connected page**

Choose **Local Control**, set **Control** to **Mic**, and leave **Press behavior** on **Toggle**.

<img src="assets/guide-mic-button.png" width="420" alt="Local Control settings with Control set to Mic and Press behavior set to Toggle.">

Press the key to mute or unmute that page's microphone. The page must have a microphone enabled. To control someone else's mic, choose **Guest Command** instead.

### Pick your next control

| I want to… | Add this action | Choose these settings |
| --- | --- | --- |
| Switch a saved Studio scene | **Live Studio** | **Switch scene**, then [choose a scene](#live-studio). |
| Switch a Mixer layout | **Mixer Control** | **Mixer layout**, then a layout number. [See below](#mixer-slots-and-layouts). |
| Mute a guest | **Guest Command** | **Mic**, choose the guest, then **Turn off**. |
| Toggle my camera | **Local Control** | **Camera** → **Toggle**. |
| Share a screen alongside my camera | **Local Control** | Choose **Screen Share**, then **Match page button** to follow the publisher's toolbar, or **Add screen on the same connection** to keep the camera. Choose the screen in the publisher's browser. Press the key again to stop. |
| Hold to talk | **Local Control** | **Mic** → **Hold to talk**. |
| Hold to talk with an OBS mic | **Local Control** | **Mic** > **Hold to talk** > **Control OBS mic**. [Setup](captions-and-obs.md). |
| Start / stop recording | Two **Local Control** keys | **Record** → **Start recording** on one; **Stop recording** on the other. |
| Add a guest to a scene | **Guest Scene** | Choose the guest and scene, then **Toggle**. |
| See connected guests | **Guests List** | **All connected guests**. |

For an existing Screen Share key, change **Screen share mode** from **Replace camera** to **Match page button**. Mode selection requires a publisher page that supports the `screenshare` API action.

Reload, hangup, recovery, and transfer actions ask for a second press by default. For a guest hangup or transfer, check the name on the key before pressing again. Let the prompt expire to cancel.

### Read the keys

<img src="assets/command-icons-preview.png" width="560" alt="Example command keys: green Mic On and Camera On, red Speaker Off, and neutral grey keys for Record, layouts, PTZ, and other commands.">

| Appearance | Meaning |
| --- | --- |
| 🟢 **Green + check** | Connected, selected, on, or ready. Read the key's label. |
| 🔴 **Dark red + X** | Off, inactive, or unavailable. |
| ⚪ **Grey** | Waiting, or a command without an observed on/off state. |
| 🟠 **Amber + lightning** | A Custom Command; the colour does not show connection status. |

A warning flash means you should select the button and read **Last action** in its settings. Check the VDO.Ninja page before repeating a command whose reply was missing.

---

## Live Studio

1. Open **Live Studio** from Connection Status and arrange your scenes in the browser.
2. Drag **Live Studio** onto a key. Choose **Switch scene** and pick a scene from the list.
3. Press the key to switch. The active scene's key lights up, including when you switch in the browser.

<img src="assets/guide-live-studio.png" width="350" alt="Live Studio settings with Switch scene set to 2. Interview."> <img src="assets/guide-studio-keys.png" width="350" alt="Example keys for three scenes, previous, next, update, and ten layout presets. Interview and Auto are active.">

Keys follow positions in the scene list. If you move a scene, check the names on your keys. You can also enter a scene number before connecting, starting at 1.

**Next scene** and **Previous scene** wrap around the list. **Update scene** sends the current layout to the output again.

**Apply layout preset** changes the current scene. Choose a preset to rearrange the guests on stage, or pick a saved layout under **Custom** to restore its guest slots and pinned sources. Use **Duplicate** in Studio first to keep the original scene.

To make a reusable layout, click **Save layout** in Studio. The key follows the layout when you rename it. If you delete it, choose another layout for the key.

To bring your panel back after **Solo** or **Side by Side**, enable **Design > Restore guests on larger layouts** in Studio. Then press **Grid** or **Spotlight**. Guests you left backstage stay there. **Auto** brings in all connected guests who aren't waiting for activation.

To control one guest at a time, set a **Select Guest** key to **Select next guest**. Add two **Guest Command** keys with **Selected guest** as the target. Use **Studio Stage** to toggle that guest on and off stage, and **Studio Spotlight** to give them the largest tile. **Activate Guest** is for guests waiting to enter the room.

To reuse Mixer layouts, choose **Export all scenes and settings to disk** in Mixer, then **Import** in Studio. Each layout appears as a scene and a saved layout. Use **Switch scene** to return to the edited scene or **Apply layout preset > Custom** to recall the original arrangement. Check guest slots before going live. Mixer effects, media overlays and room settings stay in Mixer.

## Mixer slots and layouts

### Switch layouts while working in OBS

Use **Mixer Control** buttons to switch layouts without giving the Mixer browser window focus. Keep Mixer open and connected.

<img src="assets/guide-mixer-obs.png" width="760" alt="Illustration: a Stream Deck sends API control to an open VDO.Ninja Mixer on one monitor while the mouse is in OBS on another monitor.">

*Example setup: Stream Deck controls Mixer while you work in OBS.*

1. Create or arrange the layouts you want in your **Mixer room**.
2. In Stream Deck, drag **Mixer Control** onto an empty key.
3. Set **Control** to **Mixer layout**.
4. Enter the **Layout number**. Repeat for each layout you want on a button.

<img src="assets/guide-mixer-layout.png" width="420" alt="Mixer Control settings: Control is Mixer layout and Layout number is 1. The optional title reads Layout on one line and 1 on the next.">

<img src="assets/guide-layout-numbers.png" width="840" alt="Layout number guide: enter 0 for automatic layout, 1 for the first configured layout, and 2 for the second configured layout.">

**Use API layout numbers:** **0** is automatic; **1** is the first configured layout; **2** is the second, and so on. These differ from Mixer's keyboard shortcuts. No Stream Deck button needs to be reserved for **Create Layout**.

**Try it:** click into OBS, then press a layout button. Mixer should change to that layout without you clicking its browser window.

**Button pictures:** the plugin uses a layout icon and title. For a matching layout thumbnail, manually assign a custom image in Stream Deck; thumbnails do not sync automatically from Mixer.

### Put a guest in a Mixer slot

Choose **Mixer Control → Assign guest to mixer slot**. Select the guest, then enter the destination slot.

| Setting | What it identifies |
| --- | --- |
| **Guest position**, such as G2 | Who to move: the guest number shown in the director. |
| **Destination mixer slot**, such as 1 | Where that guest appears in the Mixer layout. |
| **Destination mixer slot 0** | Removes the guest's slot assignment. |

For example, **Guest position 2 → Destination mixer slot 1** puts guest G2 into Mixer slot 1.

---

## More ways to use the plugin

### Choose a guest

Use Live Studio, Mixer, or the director for guest controls. Choose how a button finds its guest.

| Guest source | Use it when… |
| --- | --- |
| **Guest position (G1, G2…)** | You want to follow a numbered position in the director. |
| **Stream ID** | Pick a stream from the list or enter its ID with **Manual ID**. To target only the current connection, enter its UUID. |
| **Selected guest** | You want several buttons to follow your **Select Guest** keys. Select a guest first. |
| **First held guest** | You want the first guest waiting to be activated. **Activate Guest** needs VDO.Ninja v30.2+. |

### Use an existing page or a camera

<details>
<summary><strong>Keep an existing page, or choose a different page type</strong></summary>

If the page URL already contains `api=`, paste the full URL into **Connection key or VDO.Ninja link**, then click **Test connection**. The plugin keeps the room, password, and other options in your link.

For a link without `api=`, choose **Existing VDO.Ninja URL** under **Page to control**. Paste the link, then open the generated link in place of the original page.

| Page to control | Use it for |
| --- | --- |
| **Director mixer room** | Guest controls and Mixer layouts. |
| **Live Studio** | Guest controls, saved Studio scenes, and layout presets. |
| **Push camera** | Publishing your camera with a stream ID. |
| **View stream** | A page that watches a stream. |
| **Scene / clean output** | A room's output scene. |

**Local Control** always affects the connected page, even if it runs on another computer.

</details>

### Use a self-hosted or preview site

<details>
<summary><strong>Change the VDO.Ninja site used for new links</strong></summary>

1. Expand **Connect VDO.Ninja**, then **Advanced and self-hosted setup**.
2. Set **VDO.Ninja base URL** to the address of your installation or preview site. The default is `https://vdo.ninja/`.
3. Close the old controlled tab, click **Open VDO.Ninja**, and test again.

For **Existing VDO.Ninja URL**, edit the address in the link itself.

</details>

### Use Stream Deck + dials

<details>
<summary><strong>Adjust volume, PTZ, and other values with a dial</strong></summary>

Choose **Dials** in Stream Deck, then drag **Value Dial** or **PTZ Dial** onto a dial.

| Action | Controls |
| --- | --- |
| **Value Dial** | Volume, audio panning, bitrate, or buffer delay. |
| **PTZ Dial** | Supported camera zoom, pan, tilt, focus, or local exposure. |

**Turn** to change the value. Set the step size and use **Invert dial direction** if needed.

**Press or tap** to run the chosen **Dial press / touch** action. Value Dial resets by default; PTZ Dial sends no command by default.

For example, volume **100** with step **5** becomes **95** after one counterclockwise click. Press to return to the reset value, **100** by default. Local volume is a percentage. Guest volume uses the director's nonlinear slider level: **100** is normal gain, and **200** is about **8.3 times** normal gain.

**PTZ:** add `&ptz` to the camera page URL and approve the browser's camera-control permission. The camera must support the control. For guest PTZ, use the guest's camera link.

**Audio panning:** add `&panning` to the controlled page URL. This adjusts the incoming audio heard on that page.

</details>

---

## Troubleshooting

| What you see | What to do |
| --- | --- |
| **Set API Key** | Finish [connecting your page](#connect-your-page). |
| **Live Studio scene controls unavailable** | Close other tabs using the key. Open the current web Studio from **Connection Status** and click **Test connection**. On older Studio versions, check for and remove `api` or `osc` from guest and output links before sharing. |
| **No VDO page / timeout** | Keep the page open, let it load, then **Test connection**. Check that its URL uses the same `api` key. |
| **Guest missing / no selection** | Check the guest's G number or stream ID. With **Selected guest**, select a guest first. |
| **Mic / Camera inactive** | Enable that media source on the connected page. A director with no local camera cannot toggle one. |
| **Wrong page responds** | Close other tabs using the same API key. Use a different key for each separately controlled page. |
| **Layout only works with browser focus** | Replace the Stream Deck hotkey with **Mixer Control → Mixer layout**. |
| **Named scene will not Force On/Off** | Use **Toggle**, or a page that reports live scene membership. |
| **PTZ does nothing** | Check `&ptz`, browser permission, and camera support. |
| **Key title is cropped** | Select the key and open the [T font settings](https://help.elgato.com/hc/en-us/articles/360027958532-Elgato-Stream-Deck-Custom-Titles-for-Actions). Choose Arial, size 9, regular, and bottom alignment for both states. Existing keys keep their saved font settings after an update. Shorten long custom titles or add a line break. |
| **Copy fails** | Click **Show key**, then select and copy the key or link manually. |

## Useful links

- **[Download the plugin](https://github.com/steveseguin/vdo-streamdeck/releases/latest)** — installers and release notes.
- **[Watch the demo](https://steveseguin.github.io/vdo-streamdeck/)** — see guest controls in use.
- **[All plugin actions](../README.md#choose-an-action)** — a short overview of the available controls.
- **[API references](README.md)** — for custom commands and integrations.
- **[Build from source](../plugin/README.md#build)** — for developers.
