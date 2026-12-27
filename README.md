# Living tiles

Free cards for Home Assistant dashboards. A tile that shows the thing itself, in plain words, instead of a device name and a number.

[![Open Marketplace repository on My Home Assistant](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=Radushka&repository=living-tiles&category=plugin)

![Living tiles: a light turns on, a shade closes, the garage opens, the song changes, the front door opens](images/living-tiles.gif)

## What is in the pack

1. **Light tile.** The lamp's real color and brightness glow inside the tile. It says "Warm, soft" or "Off since 7:34 PM". Slide across to dim, tap to turn on or off, hold for details.
2. **Shade tile.** Your window, with the real sky over your home behind it, and the cloth drawn as far as your shade really is. Pull the bar to move it.
3. **Climate tile.** Warmth rises in the tile while the room heats. It tells you when the room will be comfortable, like "Cozy by 10 PM".
4. **Lock and Door tile.** The tile is the door. "Open 12 min" instead of "on". Tap to lock, press and hold to unlock. Garage doors roll up.
5. **Now playing tile.** The album cover's own colors fill the tile while music plays. It says "3 min left" instead of showing a progress bar.
6. **Robot vacuum tile.** The tile is the floor. The robot crosses it lane by lane and leaves a clean trail. At home it rests at its dock. It says "Cleaning, 18 min in" or "Cleaned today, done at 10:12 AM". Tap to start or pause, press and hold to send it home.
7. **Fan tile.** The tile is the fan. Its blades turn as fast as the real fan, a standing fan sways, a ceiling fan turns backwards when reversed. Slide across to set the speed, tap to turn on or off.
8. **Say tile.** Pick any device and the tile writes its own sentence, like "Air is getting stale". No templates needed.
9. **Home line.** One quiet line with only what needs you, like a door left open or a leak. When all is well, it says "Everything is calm".
10. **Sky card and Window clock.** The coming hours painted as real sky, and a clock that is a window on the sky right now.
11. **Try Living tiles.** Makes a copy of one of your dashboards with Living tiles in place of the cards they can replace. Your dashboard stays as it is.

A few things that make them different:

1. Names clean themselves. In the Kitchen, "Kitchen Ceiling Light 2" shows as "Ceiling 2".
2. Everything is in the visual editor. No card-mod and no CSS.
3. Five looks: Glass, Monochrome, Paper, Daylight, and My theme (which follows your own Home Assistant theme).
4. English, French, German and Spanish, following your Home Assistant language.

![The five looks](images/looks.jpg)

## Install

The quickest way: select this button, and your Home Assistant opens Living tiles in Marketplace.

[![Open Marketplace repository on My Home Assistant](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=Radushka&repository=living-tiles&category=plugin)

Or by steps:

1. Open **Marketplace** in the Home Assistant sidebar.
2. Select **Add from link**, paste `https://github.com/Radushka/living-tiles`, and select **Add**.
3. Open **Living tiles**, install it, and reload your browser.
4. Edit a dashboard, select **Add card**, and search for "Dashboard Studio". Every card is in the card picker, with a preview.

On Home Assistant before 2026.11, Marketplace was called HACS. There, open HACS, open the menu (three dots), choose **Custom repositories**, add the same link with the type **Dashboard**, and download **Living tiles**.

By hand: download `dashboard-studio-cards.js` from the latest release, copy it to `config/www/`, and add `/local/dashboard-studio-cards.js` as a JavaScript module under Settings, Dashboards, Resources.

## Light tile

```yaml
type: custom:dashboard-studio-light-tile
entity: light.kitchen_ceiling
look: glass
```

## Shade tile

![Shade tiles](images/shades.jpg)

```yaml
type: custom:dashboard-studio-shade-tile
entity: cover.living_room_shade
weather: weather.home   # optional: the sky's weather
look: glass
```

Curtains part from the middle. Words like "Half open, dark outside" or "Open, sunset 4:47 PM".

## Robot vacuum tile

![Robot vacuum tile](images/robot-vacuum.gif)

```yaml
type: custom:dashboard-studio-vacuum-tile
entity: vacuum.roomba
look: glass
```

The floor it cleaned today stays clean. "Charging" while it fills its battery, and "Stuck, needs a hand" with a red edge when it needs you. The battery comes from the robot or from the battery sensor on its device. Robot names drop the maker and the model, so a robot in the Kitchen is called "Kitchen".

## Fan tile

```yaml
type: custom:dashboard-studio-fan-tile
entity: fan.bedroom_ceiling
look: glass
fan_type: auto   # or ceiling, standing
```

The tile is the fan. Its blades turn as fast as the real fan; they speed up for a moment when it starts and coast to a
stop when it is turned off, and at high speed they blur into a disc. A standing fan's head sways while it oscillates;
a ceiling fan (found by its name, or because it can turn the other way) turns backwards when it is reversed. Slide
across the tile to set the speed: a fan with a few speeds clicks into its own steps (Low, Medium, High), and the fan
gets one command when you let go. Tap turns it on or off; press and hold opens the details. Words like "Medium,
swaying", "Sleep", "Off since 6:10 PM", or "High, on for 4 h" for a fan left running.

## Say tile

![Say tiles](images/say.jpg)

```yaml
type: custom:dashboard-studio-say-tile
entity: binary_sensor.back_door
words:
  "on": Garage open   # optional: your own words win
```

## Home line

```yaml
type: custom:dashboard-studio-home-line
max: 3                 # how many things at once
exclude:               # never these
  - sensor.old_phone_battery
```

Most urgent first: water, smoke, a door open, a lock left open, a battery, lights on when nobody is home.

## Climate tile

```yaml
type: custom:dashboard-studio-climate-tile
entity: climate.living_room
look: glass
```

1. While the room heats, warmth rises in the tile from below. While it cools, cool air falls from above.
2. It says when the room will be comfortable, like "Cozy by 10 PM". The time comes from how fast the room has really changed in the last two hours, so it needs about 20 minutes of heating first.
3. The one number is the temperature inside, at the top right.
4. Slide across the tile to set the target. The new target is sent once, when you let go. A tap opens the details.

## Lock and Door tile

![Lock and Door tiles](images/doors.jpg)

```yaml
type: custom:dashboard-studio-lock-tile
entity: lock.front_door
door: binary_sensor.front_door   # optional; found by itself on the same device or in the same room
look: glass
```

1. The tile is the door. It stands open while the door is open, and the bolt shows in the frame when it is locked.
2. It says "Open 12 min", "Unlocked 4 min" or "Locked since 10:03 PM". A door left open turns the edge amber, then red.
3. Tap to lock. Press and hold to unlock: a ring fills around the handle, so the lock never opens by accident.
4. A door sensor on its own works too, without a bolt.
5. A garage door is drawn as a garage door, in panels, and it rolls up when it opens. A garage door opener works on its own too: a tap closes it, and opening it takes a press and hold.

## Now playing tile

![Now playing tiles](images/now-playing.jpg)

```yaml
type: custom:dashboard-studio-media-tile
entity: media_player.kitchen
look: glass
name_from: room   # room (the default: "Kitchen") or speaker (the speaker's own name)
```

1. The cover's own colors fill the tile while the music plays, and drift very slowly. When it pauses, they rest and fade.
2. It says "Bohemian Rhapsody, 3 min left", "Paused 10 min ago" or "Quiet since 6:10 PM". No progress bar.
3. Slide across the tile for the volume. Tap to play or pause. Press and hold for the player's details.
4. The Day ribbon shows when music played today.
5. Grouped speakers, moving music between rooms, and the record and sleeve looks stay in Dashboard Studio.

## My style (every Living tile)

Every Living tile takes the same style settings, in the visual editor under "My style", or in YAML. No card-mod is needed.

```yaml
type: custom:dashboard-studio-light-tile
entity: light.reading_lamp
style:
  corners: 18            # 0 (square) to 32
  glow: strong           # none, soft, normal, strong
  accent: [255, 159, 10] # the color for "on"
  word_size: large       # small, normal, large
  picture_only: false    # true shows only the picture
  icon: mdi:lamp         # your own icon
  day_ribbon: true       # the thin line that shows when it was on today
  everywhere: true       # use this style on all my tiles
words:
  "on": Reading light    # your own words for a state
tap_action:
  action: navigate
  navigation_path: /dashboard-home/living
hold_action:
  action: more-info
slide: true              # Light tile: slide across to dim
```

1. A tile's own setting always wins over the shared style.
2. The shared style is saved in your own Home Assistant user settings, so it follows you to every device where you sign in.
3. To stop sharing, turn on "everywhere" on a tile with no other style settings.

## Sky card

```yaml
type: custom:dashboard-studio-sky-card
entity: weather.home
look: paper
hours: 12              # 6 to 24
hour_labels: auto      # auto, or how many hour labels along the bottom (0 hides them)
temperature: feels     # feels (feels like) or actual
name: Outside          # optional
show_sentence: true    # the sentence on top
show_icon: true        # the weather icon on top
show_temperature: true # the big temperature number
show_sun_times: true   # sunset and sunrise times
show_rain_times: true  # the times over rain and snow
warm_cold_colors: true # warm hours glow amber, cold hours turn icy
moon_and_stars: true   # the moon and the stars at night
credit: true           # the small Dashboard Studio mark; false hides it
my_moment: "07:30"     # optional: a time of your day, pinned on the sky with its temperature
my_moment_name: Dog walk
tap_action: more-info  # a tap opens the weather details; none keeps the card still
```

Every setting is also in the card editor.

## Window clock

```yaml
type: custom:dashboard-studio-clock-card
entity: weather.home   # optional
look: glass
```

## Try Living tiles

```yaml
type: custom:dashboard-studio-import
tiles_look: theme      # the look of the new tiles
```

It lists your dashboards with cards that can become Living tiles, and makes a copy of the one you choose. Only an administrator can use it.

## Good to know

1. The Day ribbon and "Cozy by" use Home Assistant's history, which is on by default. "Cozy by" needs about 20 minutes of heating first.
2. The Shade tile's sky uses a weather entity.
3. The Sky card, Window clock and Home line carry a tiny Dashboard Studio mark. Turn it off in the editor, or with `credit: false`.

## Where these come from

These tiles come from [Dashboard Studio](https://lukaps.com/dashboardstudio/), a wall display for tablets and TVs. There, the same tiles go one step further: a whole room becomes one picture of its light, one slide dims the room, and the wall wakes when you walk up. The cards here are free and complete on their own.

Questions and ideas are welcome in the issues.

## Build from source

The cards are written in Svelte. The source is in `cards/` (the Home Assistant card wrappers) and `src/` (the tiles themselves).

```sh
npm ci
npm run build
```

This makes `dist-cards/dashboard-studio-cards.js`. Each release is built the same way by the Release workflow in `.github/workflows/release.yml`, and the file HACS installs is the one attached to the release.

## License

MIT. Free to use, change and share.
