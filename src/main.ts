import './style.css';
import './menu.css';
import './compass.css';
import './questBook.css';
import './controls.css';
import { Action, Input } from './core/input';
import { GLYPHS, Gamepad, type PadFamily } from './core/gamepad';
import { MouseLook } from './core/mouseLook';
import { cardFor, CONTROLS, DEVICE_NAMES, PLACE_CONTROLS, type Device } from './data/controls';
import { controlRow, writeHow } from './ui/controlsPage';
import { unlock, type Feat } from './systems/achievements';
import { startLoop } from './core/loop';
import { driveBeats, hoursUsed, routeSights, type RouteSight } from './data/beats';
import { CAMPS, campaignNodes, chapterAt, ending, roadDrives, stopLevel, isCampId, kmDone, routeKm, CHECKPOINT_MIN, type CampId, type CampaignNode, type DriveNode, type FootNode, type Line, type Scene, type SceneBg } from './data/campaign';
import { SPEAKER_COLOUR, SPEAKER_NAMES, portrait } from './ui/portraits';
import { questsFor, campTrust, nightReady, type Quest } from './data/quests';
import { newCampaign, type GraphicsQuality } from './storage/save';
import { lvl, paintColour, storyRules, storyVehicle } from './data/upgrades';
import { FootWorld, MALL_TEST, PISTOL, stairFlights, type FootLevel } from './systems/foot';
import { FootControls, onStickSide } from './core/footControls';
import type { DogJob } from './systems/dogJobs';
import { Heart, moodFor, setMood } from './render3d/mood';
import { Foot3D } from './render3d/foot3d';
import { nextDriveView, nextFootView, VIEW_NAMES } from './render3d/views';
import { RIDE_PAINTS, VEHICLES, isVehicleId, ridePaintColour, type AbilityKind, type VehicleDef } from './data/vehicles';
import { isMapId, MAPS, type MapDef } from './data/maps';

/** Free Run rules for a road: its grip and its road event. */
const freeRules = (m: MapDef): RunRules => ({ ...FREE_RULES, grip: m.grip, event: m.event, city: m.id, fares: true });
import { damageStage } from './render3d/rideFx';
import { hasSpeech } from './audio/clips';
import { Ambience, type AmbienceMix } from './audio/ambience';
import { Music } from './audio/music';
import { Renderer3D } from './render3d/renderer3d';
import { Cinematic, type CineKind } from './render3d/cinematic';
import { LampScene } from './render3d/lampScene';
import { RopeScene } from './render3d/ropeScene';
import { Ride } from './systems/ride';
import { TowerScene } from './render3d/towerScene';
import { Beam } from './systems/beam';
import { taskProp } from './render3d/taskProps';
import { WideScene, type Film } from './render3d/wideScene';
import { LampPlay } from './ui/lampPlay';
import { RopePlay } from './ui/ropePlay';
import { PLACES, type PlaceId, type PlacePlay, type PlaceStage } from './ui/placePlay';
import { TowerPlay } from './ui/towerPlay';
import { Climb } from './systems/climb';

import { StoryStage } from './render3d/stage';
import { BEATS, type Beat as Blocking } from './render3d/blocking';
import type { Region } from './render3d/checkpoints';
import { PART_NAMES, roadEventFor, type Part } from './systems/roadTrip';
import { HuntHud } from './ui/huntHud';
import { SOFT } from './systems/footTasks';
import { BIRDS_WAKE, doorBed, farEvery, farSounds, footBed } from './audio/places';
import { CompassBar, footMarks, type Mark } from './ui/compass';
import { driveGoal, whatToDo } from './ui/goal';
import { surfaceFor, roomFor, themeFor, hurtLevel, groanAt, squeals, STEP_EVERY, driveRevs } from './audio/mix';
import { cineBed, cineMusic, cineRevs, cuesBetween, type CineName } from './audio/cineScore';
import { beatsIn, flagsAllow, forkDrive, moodOf, pickShot, stageTime, typedChars, visibleLines, type Shot } from './systems/staging';
import { t } from './i18n';
import { el, newSeed, save, sfx, store, ui, type State } from './app/core';
import { PerfWatch } from './systems/perf';
import { shadersPending } from './render3d/warm';
import { Veil } from './ui/veil';
import { bodiesFor, qualityFor, readDevice } from './systems/device';
import { keepBodies } from './render3d/bodyCache';
import { Awake } from './core/awake';
import { Haptics, PIECE_FEELINGS, phoneMotor, switchTick } from './core/haptics';
import { nextIn, wrapIn, type Box } from './ui/nav';
import { DynamicResolution, FpsMeter } from './systems/frameRate';
import { Gearbox } from './systems/vehicleBody';
import { ABILITY, CHEST_COINS, FREE_RULES, World, type PowerKind, type RunRules } from './systems/world';
import { ObstacleKind, ZOMBIE_KINDS } from './data/obstacles';
import { addRun, dailyChallenge, dayKey, fillMissions, missionText } from './systems/missions';
import { BALANCE as B } from './data/balance';
import { HUNT_PRIZE, MISSION_SET, SECRETS, SET_BONUS, huntNext, huntWord, levelFor, levelReward, reportCard } from './systems/freeRun';
import { formatDistance } from './ui/format';
import { installGrade } from './render3d/grade';
import { setUltra, ultraOn } from './render3d/post';
import { installBend } from './render3d/bend';
import { installShadowFilter } from './render3d/shadows';
import { saveSlots } from './app/saveSlots';
import { missionsPage } from './app/missionsPage';
import { guide } from './app/guide';
import { support } from './app/support';
import { mapPicker } from './app/mapPicker';
import { settingsPage } from './app/settingsPage';
import { backup } from './app/backup';
import { workshop } from './app/workshop';
import { garagePage } from './app/garagePage';
import { photoMode } from './app/photo';
import { questBook } from './app/questBook';
import { noticeBoard } from './app/board';
import { chapterSelect } from './app/chapters';
import { finale } from './app/finale';
import { routeMap } from './app/route';
import { cinePlayer } from './app/cine';
import { dogHelp } from './app/dogHelp';
import { padInput } from './app/pad';
import { storyStrip } from './app/strip';

// One look for every scene: aerial perspective, valley haze and the colour grade (grade.ts).
installGrade();
installBend();
installShadowFilter();


/** Countdown beats: 3, 2, 1 then GO, in seconds. */
const BEAT = 0.55;
const SLOWMO_TIME = 0.55;
const SLOWMO_SCALE = 0.3;

// One global error handler: show a friendly restart screen instead of a frozen page.
let crashed = false;
function showError(err: unknown): void {
  console.error(err);
  if (crashed) return;
  crashed = true;
  const box = document.getElementById('error');
  if (box) box.hidden = false;
}
window.addEventListener('error', (e) => showError(e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => showError(e.reason));
document.getElementById('btnReload')?.addEventListener('click', () => location.reload());

function boot(): void {
  const app = el('app');
  const canvas = el<HTMLCanvasElement>('game');

  el('menuVersion').textContent = `Part 1 · v${__APP_VERSION__.replace(/\.0$/, '')}`;
  // Achievements already earned before v2.0 unlock quietly.
  unlock(save);
  const music = new Music(sfx);
  const ambience = new Ambience(sfx);
  /** The backdrop of the scene on screen, for its background sound. */
  let sceneBgNow: SceneBg | null = null;
  /** Today's word hunt, reset each day. */
  const hunt = (): { word: string; found: number } => {
    const day = dayKey(new Date());
    if (save.hunt.day !== day) save.hunt = { day, found: 0 };
    return { word: huntWord(day), found: save.hunt.found };
  };
  const huntLetter = (): string | null => {
    const h = hunt();
    return huntNext(h.word, h.found);
  };
  /** The word with found letters shown and the rest as blanks, e.g. "C H _ _". */
  const huntShown = (): string => {
    const h = hunt();
    return [...h.word].map((ch, i) => (i < h.found ? ch : '_')).join(' ');
  };
  let map: MapDef = isMapId(save.selectedMap) ? MAPS[save.selectedMap] : MAPS.mumbai;
  let vehicle: VehicleDef = isVehicleId(save.selectedVehicle) && save.ownedVehicles.includes(save.selectedVehicle) ? VEHICLES[save.selectedVehicle] : VEHICLES.auto;
  /** What is driven on this Free Run road: the ride from the garage, or Raj's SUV in the dead city. */
  const freeRide = (): VehicleDef => (map.dead ? storyVehicle(save.upgrades) : vehicle);
  const world = new World(freeRide(), newSeed(), map.laneCount, map.mix);
  /** Gives the world this road's ride, traffic, grip and road event. The dead city adds the SUV's ram bar and roof gun, but no fuel to run out of. */
  const setFreeRoad = (): void => {
    const rules = map.dead ? { ...storyRules(save.upgrades), ...freeRules(map), ram: 1 + lvl(save.upgrades, 'ram'), gun: Math.max(1, lvl(save.upgrades, 'gun')) } : freeRules(map);
    world.configure(freeRide(), map.laneCount, map.mix, rules);
  };
  // Free Run is the first mode: its road is there from the start.
  setFreeRoad();
  // The first time on this device: pick the graphics level it can hold.
  const pickLevel = (): void => {
    const facts = readDevice();
    save.settings.graphics = qualityFor(facts);
    save.settings.gfxFor = facts.gpu.slice(0, 160) || 'unknown';
    save.settings.ultra = false;
    save.settings.autoLow = save.settings.graphics === 'low';
    store.save(save);
  };
  if (save.settings.gfxAuto && !save.settings.gfxFor) pickLevel();
  keepBodies(bodiesFor((navigator as Navigator & { deviceMemory?: number }).deviceMemory, matchMedia('(pointer: coarse)').matches));
  let renderer: Renderer3D;
  try {
    renderer = new Renderer3D(canvas, world, save.settings.graphics, map);
  } catch (err) {
    // Every picture in the game is drawn in 3D: without it, say so and what to do.
    el('errorTitle').textContent = 'This game needs 3D graphics';
    el('errorText').textContent = 'Turn on hardware acceleration in the browser’s settings, or try the latest Chrome, Edge, Firefox or Safari.';
    throw err;
  }
  /** A Free Run ride's paint, or undefined for stock. */
  const freePaint = (v: VehicleDef): string | undefined => ridePaintColour(v, save.ridePaint[v.id]);
  /** Shows the ride of this Free Run road, in its paint. */
  const showFreeRide = (): void => renderer.setVehicle(freeRide().id, map.dead ? paintColour(save.paint) : freePaint(vehicle));
  showFreeRide();
  // Ultra is a desktop finish: phones and tablets keep the lighter High path.
  const canUltra = !matchMedia('(pointer: coarse)').matches;
  const applyUltra = (): void => {
    setUltra(renderer.webgl, canUltra && save.settings.ultra && save.settings.graphics === 'high');
  };
  if (canUltra && save.settings.ultra && save.settings.graphics === 'high') {
    applyUltra();
    renderer.setQuality(save.settings.graphics);
  }
  // Steady frames: adaptive resolution and the optional FPS counter.
  const dynRes = new DynamicResolution();
  // The engine note climbs through the gears and dips on each shift.
  const gearbox = new Gearbox([8, 12, 16, 21, 28]);
  const fpsMeter = new FpsMeter();
  const fpsEl = el('fpsMeter');
  const staBar = el('hudSta');
  const staFill = el('hudStaFill');
  fpsEl.hidden = !save.settings.showFps;
  // On-foot sections draw with the same WebGL renderer.
  const foot = new FootWorld(newSeed());
  const foot3d = new Foot3D(renderer.webgl, foot, app);
  // Light shafts indoors are additive overdraw: off on Low.
  foot3d.shaftsOn = save.settings.graphics !== 'low';
  foot3d.onAlarm = () => haptics.play('found');
  foot3d.onStrike = (x, y) => {
    const at = heard(x, y, 20);
    sfx.zombie('hit', at?.pan ?? 0, at?.near ?? 1);
    haptics.play('heavy');
  };
  foot3d.onWrench = () => sfx.hit('axe');
  foot3d.onBark = (k) => (k === 'growl' ? sfx.growl() : sfx.bark());
  /** The 3D cut scenes: the opening over the city, the arrival at the camp, and the gates opening. */
  const cine = new Cinematic(renderer.webgl);
  /** The cut scene on screen: one of Cinematic's, or the one a place with rules of its own plays itself. */
  let film: Film | null = null;
  /** The relay tower or the lamp at Jaitapur, while Raj is up there (ui/placePlay.ts). */
  let spot: PlacePlay | null = null;
  const stage = new StoryStage(renderer.webgl);
  /** The main menu's backdrop: an abandoned street in the rain, built when the menu first shows. */
  const menuBg = new Cinematic(renderer.webgl);
  /** A short dip from black when the 3D view cuts to a new place, so cuts never pop. */
  const curtain = document.createElement('div');
  curtain.className = 'curtain';
  el('game').after(curtain);
  /** The dark card over the work of building a new place. */
  const veil = new Veil(app);
  const dip = (): void => {
    if (veil.on) return;
    curtain.classList.remove('is-on');
    void curtain.offsetWidth;
    curtain.classList.add('is-on');
  };
  /** Fades to black, changes what is behind, and comes back up: from the road or a level to a scene. */
  let cutting = false;
  const softCut = (then: () => void): void => {
    if (cutting) return;
    cutting = true;
    curtain.classList.remove('is-on');
    curtain.classList.add('is-down');
    window.setTimeout(() => {
      cutting = false;
      curtain.classList.remove('is-down');
      dip();
      then();
    }, 340);
  };
  const footIn = new FootControls(el('footPad'), el('stickBase'), el('stickKnob'), el('btnAttack'), el('btnDodge'), el('btnSneak'));
  const huntHud = new HuntHud(el);
  const pad = new Gamepad();
  pad.dead = save.settings.padDead;
  let padOn = false;
  /** The controller is what the player is using now, not the screen or the keys. */
  let padUsed = false;
  let padFam: PadFamily = 'xbox';
  /** Everything the player feels: see core/haptics.ts. */
  const motor = phoneMotor(navigator);
  const tick = motor === 'tick' ? switchTick(document) : null;
  const haptics = new Haptics({
    padReady: () => padOn && padUsed && pad.motors !== 'none',
    rumble: (q) => pad.rumble(q.ms, q.strong, q.weak, q.lt, q.rt),
    vibrate: (pattern) => {
      if (document.hidden) return false;
      if (tick) return tick();
      try {
        return navigator.vibrate?.(pattern) ?? false;
      } catch {
        return false;
      }
    },
  });
  /** The words for what the player is holding: a controller, a touch screen, or a keyboard. */
  const byHand = (forPad: string, forTouch: string, forKeys: string): string => (padUsed ? forPad : window.matchMedia('(hover: none)').matches ? forTouch : forKeys);
  const applyHaptics = (): void => {
    haptics.phone = save.settings.vibration;
    haptics.pad = save.settings.padRumble;
  };
  applyHaptics();
  const feelPiece = (kind: string): void => {
    const f = PIECE_FEELINGS[kind];
    if (f) haptics.play(f);
  };
  const input = new Input(el<HTMLCanvasElement>('game'));
  input.sensitivity = footIn.sensitivity = save.settings.sens;
  input.bindSteer(el('steerLeft'), Action.Left);
  input.bindSteer(el('steerRight'), Action.Right);
  input.bindPedal(el('pedalGas'), 'gas');
  input.bindPedal(el('pedalBrake'), 'brake');
  const abilityBtn = el('btnAbility');
  const abilityName = el('abilityName');
  input.bindButton(abilityBtn, Action.Ability);
  /** The ride ability's button text, colour and what the player is told it does. */
  const ABILITY_UI: Record<AbilityKind, { name: string; tint: string; pop: string }> = {
    jugaad: { name: 'Jugaad', tint: '#ffc21a', pop: 'Jugaad!' },
    wheelie: { name: 'Wheelie', tint: '#7fe08a', pop: 'Wheelie!' },
    shove: { name: 'Shove', tint: '#ff8a3a', pop: 'Out of my way!' },
    horn: { name: 'Horn', tint: '#9fd4ff', pop: 'Make way!' },
  };
  let shownCharge = -1;
  let shownAbility = '';

  let state: State = 'menu';
  /** Free Run or the Story Mode test drive. `road` is the map being driven right now. */
  let mode: 'free' | 'story' | 'foot' = 'free';
  /** The current Story drive is at night (the night theme plays). */
  let driveNight = false;
  /** The ending scene and credits play their own theme. */
  let endingMusic = false;
  let squealAt = 0;
  let stepT = 0;
  let groanT = 2;
  /** Driving among the dead: any story road, or the dead city of Free Run. */
  const deadRoad = (): boolean => mode === 'story' || (mode === 'free' && !!map.dead);
  /** Each zombie's own voice: seconds to its next sound, and whether it was lunging last frame. */
  const zVoiceT: number[] = [];
  /** Seconds until something is heard far off (audio/places.ts). */
  let farT = 9;
  const zLunging: boolean[] = [];
  const fireBtn = el('btnFire');
  const fireAmmo = el('fireAmmo');
  const fireLabel = el('fireLabel');
  let shownAmmo = '';
  fireBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    footIn.pressFire();
  });
  const reloadBtn = el('btnReloadGun');
  reloadBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    footIn.pressReload();
  });
  let road: MapDef = map;
  let garageOpen = false;
  /** The current run is a campaign drive or stop (not the endless zombie run). */
  let inCampaign = false;
  /** The camp's beacon is showing on this drive (the last two drives of a campaign). */
  let beaconOn = false;
  let shownBeacon = -1;
  let footLevel: FootLevel = MALL_TEST;
  /** What the game-over card's main button does. */
  let overAction: 'again' | 'continue' | 'restart' | 'checkpoint' = 'again';
  /** Where the workshop's back button goes. */
  let shopReturn: 'pick' | 'route' | 'advance' = 'pick';
  let overReady = false;
  let overTimer = 0;
  let shownMeters = -1;
  let shownDents = -1;
  let shownScore = -1;
  let shownCombo = -1;
  let countT = 0;
  let countBeat = -1;
  let bannerTimer = 0;
  let shownFx = -1;
  let shownCoins = -1;
  let shownPowers = '';
  let mooAt = 0;
  const hudPowers = el('hudPowers');
  const POWER_NAMES: Record<PowerKind, string> = { magnet: 'Coin magnet', shield: 'Shield', double: 'Double coins', nitro: 'Nitro!', chest: 'Treasure chest!' };
  const POWER_COLOURS: Record<PowerKind, string> = { magnet: '#ff6a5a', shield: '#6ec8ff', double: '#7ee08a', nitro: '#ffab4a', chest: '#ffc21a' };
  let coinStreak = 0;
  let coinStreakT = 0;

  /**
   * Restarts a CSS animation on an element. Rewinds its running animations where it can, instead of
   * toggling the class and reading offsetWidth: that read forces a style and layout pass of the
   * whole page in the middle of a frame, which showed as a hitch each time a line or popup appeared.
   */
  const replay = (node: HTMLElement, cls: string): void => {
    if (!node.classList.contains(cls)) {
      node.classList.add(cls);
      return;
    }
    const anims = typeof node.getAnimations === 'function' ? node.getAnimations() : [];
    if (anims.length) {
      for (const a of anims) {
        a.currentTime = 0;
        a.play();
      }
      return;
    }
    node.classList.remove(cls);
    void node.offsetWidth;
    node.classList.add(cls);
  };

  const resize = (): void => {
    // Menus and words keep their share of a big screen; a phone stays at 1.
    const ui = Math.min(2.4, Math.max(1, Math.min(app.clientWidth / 1180, app.clientHeight / 700)));
    app.style.setProperty('--ui', ui.toFixed(2));
    renderer.resize(app.clientWidth, app.clientHeight, window.devicePixelRatio);
    foot3d.resize(app.clientWidth, app.clientHeight);
    cine.resize(app.clientWidth, app.clientHeight);
    spot?.scene.resize(app.clientWidth, app.clientHeight);
    if (film instanceof WideScene) film.resize(app.clientWidth, app.clientHeight);
    stage.resize(app.clientWidth, app.clientHeight);
  };
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);

  const toggle = (b: HTMLElement, on: boolean): void => {
    b.textContent = t(on ? 'On' : 'Off');
    b.setAttribute('aria-pressed', String(on));
  };
  /** Text size, colour-blind colours and shake, applied to the page and the views. */
  const applyAccess = (): void => {
    const st = save.settings;
    document.body.classList.toggle('text-l', st.textSize === 'l');
    document.body.classList.toggle('text-xl', st.textSize === 'xl');
    document.body.classList.toggle('cb', st.colourBlind);
    document.body.classList.toggle('easy-font', st.easyFont);
    document.body.classList.toggle('hi-contrast', st.contrast);
    const k = st.reduceShake ? 0.25 : 1;
    renderer.shakeScale = k;
    foot3d.shakeScale = k;
  };
  /** The camera views picked in Settings or with the camera button (see render3d/views.ts). */
  const applyViews = (): void => {
    renderer.setDriveView(save.settings.driveView);
    if (foot3d.footView !== save.settings.footView) {
      foot3d.footView = save.settings.footView;
      foot3d.resetShoulder();
    }
  };
  applyViews();
  /** Sound captions: a short line for each important sound, when the setting is on. */
  const capEl = el('captions');
  const caption = (text: string): void => {
    if (!save.settings.captions) return;
    capEl.hidden = false;
    const line = document.createElement('span');
    line.textContent = text;
    capEl.appendChild(line);
    while (capEl.children.length > 3) capEl.firstElementChild!.remove();
    window.setTimeout(() => line.remove(), 2400);
  };
  {
    // Wrap the sounds that carry meaning so each also shows its caption.
    const CAPS: Array<[keyof typeof sfx & string, string]> = [
      ['crash', '[Crash]'], ['horn', '[Horn honks]'], ['bark', '[Sheru barks]'], ['moo', '[A cow moos]'],
      ['shot', '[Roof gun fires]'], ['whack', '[Thump]'], ['radio', '[Radio crackles]'], ['fuel', '[Fuel can picked up]'],
    ];
    const s2 = sfx as unknown as Record<string, (...a: unknown[]) => void>;
    for (const [name, text] of CAPS) {
      const orig = s2[name]!.bind(sfx);
      s2[name] = (...a: unknown[]) => {
        caption(text);
        orig(...a);
      };
    }
    const PIECES: Record<string, string> = {
      helicopter: '[Helicopter overhead]', quake: '[Rumbling]', storm: '[Thunder]', temple: '[Temple bells]', horn: "[A ship's horn]", siren: '[A siren in the distance]',
      ambulance: '[An ambulance siren]', train: "[A train's horn]", powerdown: '[The power dies]',
    };
    const piece = sfx.setPiece.bind(sfx);
    sfx.setPiece = (kind: string) => {
      if (PIECES[kind]) caption(PIECES[kind]);
      piece(kind);
    };
  }
  applyAccess();
  {
    const TIPS = [
      'Puddles hide potholes. Watch the ripples.',
      'Near misses build your combo. Combos pay.',
      'Hold Brake to slow down when the road gets busy.',
      'In Story Mode, fuel cans and scrap keep the SUV going.',
      'Tanvi can fit a ram bar and a roof gun in her workshop.',
      'Snow in New York: steer a little early.',
    ];
    el('loadingTip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)]!;
  }
  const pickSeg = (id: string, v: string): void => {
    for (const b of Array.from(el(id).children)) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.v === v));
  };
  /** Settings open from the menu and from the pause screen, and go back to where they came from. */
  const openSettings = (): void => {
    el('btnResetAll').hidden = state === 'paused';
    renderSettings();
    show(ui.settings);
  };
  const closeSettings = (): void => show(state === 'paused' ? ui.paused : ui.menu);
  const renderSettings = (): void => {
    toggle(ui.btnMute, !sfx.muted);
    pickSeg('segSteer', save.settings.steerWith);
    pickSeg('segButtons', save.settings.buttons);
    toggle(el('btnLefty'), save.settings.lefty);
    pickSeg('segVibe', save.settings.vibration);
    el('vibeNote').textContent = { full: '', tick: 'Safari on iPhone allows only a light tick, and from iOS 26.5 on none', none: 'This device has nothing to vibrate' }[motor];
    toggle(ui.btnBlood, save.settings.blood);
    toggle(ui.btnTilt, save.settings.tilt);
    const ultraNow = canUltra && save.settings.ultra && save.settings.graphics === 'high';
    ui.btnGfxUltra.hidden = !canUltra;
    ui.btnGfxUltra.setAttribute('aria-pressed', String(ultraNow));
    const auto = save.settings.gfxAuto;
    el('btnGfxAuto').setAttribute('aria-pressed', String(auto));
    ui.btnGfxHigh.setAttribute('aria-pressed', String(!auto && save.settings.graphics === 'high' && !ultraNow));
    ui.btnGfxMed.setAttribute('aria-pressed', String(!auto && save.settings.graphics === 'medium'));
    ui.btnGfxLow.setAttribute('aria-pressed', String(!auto && save.settings.graphics === 'low'));
    el('gfxNote').textContent = auto ? `${{ high: 'High', medium: 'Medium', low: 'Low' }[save.settings.graphics]} suits this device` : '';
    const st = save.settings;
    el('btnFps60').setAttribute('aria-pressed', String(st.fps === 60));
    el('btnFps30').setAttribute('aria-pressed', String(st.fps === 30));
    toggle(el('btnShowFps'), st.showFps);
    for (const [id, v] of [['btnResAuto', 'auto'], ['btnRes100', 100], ['btnRes75', 75], ['btnRes50', 50]] as const) el(id).setAttribute('aria-pressed', String(st.res === v));
    toggle(el('btnFullscreen'), !!document.fullscreenElement);
    const sens = el<HTMLInputElement>('volSens');
    sens.value = String(Math.round(st.sens * 100));
    sens.style.setProperty('--fill', `${Math.round((st.sens - 0.5) * 100)}%`);
    el('btnPadGlyphs').textContent = st.padGlyphs === 'auto' ? 'Auto' : st.padGlyphs === 'xbox' ? 'Xbox' : 'PlayStation';
    pickSeg('segRumble', st.padRumble);
    el('rumbleNote').textContent = !padOn ? '' : { triggers: 'Grips and triggers', grips: '', none: 'This controller has no rumble in this browser' }[pad.motors];
    const dead = el<HTMLInputElement>('volPadDead');
    dead.value = String(Math.round(st.padDead * 100));
    dead.style.setProperty('--fill', `${Math.round(((st.padDead - 0.1) / 0.35) * 100)}%`);
    for (const [id, v] of [['btnTextM', 'm'], ['btnTextL', 'l'], ['btnTextXL', 'xl']] as const) el(id).setAttribute('aria-pressed', String(st.textSize === v));
    toggle(el('btnCb'), st.colourBlind);
    toggle(el('btnCaptions'), st.captions);
    toggle(el('btnEasyFont'), st.easyFont);
    toggle(el('btnContrast'), st.contrast);
    toggle(el('btnSpeedo'), st.speedo);
    toggle(el('btnAssist'), st.assist);
    toggle(el('btnSling'), st.sling);
    toggle(el('btnMouseLook'), st.mouseLook);
    toggle(el('btnCamInvert'), st.camInvert);
    toggle(el('btnFootGuide'), st.footGuide);
    el('rowMouseLook').hidden = !MouseLook.able;
    const cam = el<HTMLInputElement>('volCam');
    cam.value = String(Math.round(st.camSpeed * 100));
    cam.style.setProperty('--fill', `${Math.round(((st.camSpeed - 0.4) / 1.6) * 100)}%`);
    pickSeg('segPauseGfx', auto ? 'auto' : ultraNow ? 'ultra' : st.graphics);
    el('segPauseGfx').querySelector<HTMLElement>('[data-v="ultra"]')!.hidden = !canUltra;
    el('pauseGfxNote').textContent = el('gfxNote').textContent;
    foot3d.sling.on = st.sling;
    toggle(el('btnShake'), st.reduceShake);
    for (const [id, v] of [['btnViewTop', 'top'], ['btnViewChase', 'chase'], ['btnViewCockpit', 'cockpit']] as const) el(id).setAttribute('aria-pressed', String(st.driveView === v));
    for (const [id, v] of [['btnFootTop', 'top'], ['btnFootThird', 'third']] as const) el(id).setAttribute('aria-pressed', String(st.footView === v));
    el('rowVoice').hidden = !hasSpeech;
    for (const [input, v] of [[ui.volMusic, save.settings.musicVol], [ui.volSfx, save.settings.sfxVol], [ui.volVoice, save.settings.voiceVol], [ui.volAmb, save.settings.ambVol]] as const) {
      input.value = String(Math.round(v * 100));
      input.style.setProperty('--fill', `${Math.round(v * 100)}%`);
    }
  };
  const fmt = (n: number): string => n.toLocaleString('en-IN');
  const countOf = (n: number, what: string): string => `${fmt(n)} ${what}${n === 1 ? '' : 's'}`;
  /** Story line under the menu's Story Mode button; set once the campaign code below is ready. */
  let storySub = (): string => 'The night of the siren. Get out of Mumbai.';
  /** How far along the chosen road the story is: km behind them, and the road's length. Null before a road is chosen. */
  let roadKm = (): [number, number] | null => null;
  /** The menu's Continue line, or null when there is nothing to continue. */
  let continueSub = (): string | null => null;
  /** Counts a wallet number up from what it showed, so earnings tick in on the menu. */
  const tickTo = (node: HTMLElement, to: number): void => {
    const from = Number(node.dataset.n ?? to);
    node.dataset.n = String(to);
    if (from === to || to < from || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      node.textContent = fmt(to);
      return;
    }
    const t0 = performance.now();
    const step = (): void => {
      if (node.dataset.n !== String(to)) return;
      const k = Math.min(1, (performance.now() - t0) / 700);
      node.textContent = fmt(Math.round(from + (to - from) * (1 - (1 - k) * (1 - k))));
      if (k < 1) requestAnimationFrame(step);
      else replay(node, 'tick-up');
    };
    requestAnimationFrame(step);
  };
  const renderWallet = (): void => {
    tickTo(ui.walletCoins, save.coins);
    const lv = levelFor(save.freeDist);
    el('walletLevel').textContent = String(lv.level);
    el('walletLevelBar').style.setProperty('--k', (lv.into / lv.need).toFixed(3));
    tickTo(ui.walletPoints, save.points);
    ui.mapsCoins.textContent = fmt(save.coins);
    ui.best.textContent = save.bestScore > 0 ? `Best score ${fmt(save.bestScore)} · Level ${lv.level}` : 'Watch the road. It bites.';
    // The story's card: where the story stands, and the way in.
    const started = save.campaign.started;
    el('menuStoryInfo').textContent = started ? storySub().replace(/^Continue · /, '') : 'Raj, Tanvi and Lara. 300 km to safety.';
    el('menuStoryName').textContent = started ? 'Chapters' : 'New Game';
    el('menuStorySub').textContent = started ? 'Play any chapter again, or start a new story' : storySub();
    const cont = continueSub();
    const btnCont = el('btnContinue');
    btnCont.hidden = cont === null;
    el('menuContinueSub').textContent = cont ?? '';
    // Continue sits in the card of the mode it carries on: the story, or the last Free Run.
    const before = cont?.startsWith('Free') ? el('btnStart') : ui.btnStory;
    if (btnCont.nextElementSibling !== before) before.before(btnCont);
    // Each card has one main way in; everything else in it sits smaller beside or below.
    const inFree = before !== ui.btnStory;
    ui.btnStory.classList.toggle('is-main', cont === null || inFree);
    el('btnStart').classList.toggle('is-main', cont === null || !inFree);
    // One of them is the page's warm button: Continue, or without anything to continue, the story.
    ui.btnStory.classList.toggle('is-hero', cont === null);
    const km = started ? roadKm() : null;
    el('menuRoad').hidden = km === null;
    if (km) {
      el('menuRoad').style.setProperty('--k', (km[0] / km[1]).toFixed(3));
      el('menuRoadKm').textContent = `${km[0]} of ${km[1]} km`;
    }
  };
  renderSettings();
  renderWallet();

  // Free Run goals: missions, today's challenge and the daily reward.
  const today = (): string => dayKey(new Date());
  const refreshGoals = (): void => {
    save.missions = fillMissions(save.missions, save.missionLevel, (n) => Math.floor(Math.random() * n), save.ownedMaps);
    const d = today();
    if (save.daily.day !== d || !save.daily.mission) save.daily = { day: d, mission: dailyChallenge(d), done: false };
  };
  refreshGoals();
  const canClaim = (): boolean => save.streak.last !== today();

  const show = (which: HTMLElement | null): void => {
    if (which === ui.menu) {
      renderWallet();
      el('missionsDot').hidden = !canClaim();
    }
    for (const o of [ui.menu, ui.paused, ui.over, ui.settings, ui.maps, ui.garage, ui.storyPick, el('workshop'), el('scene'), el('route'), el('cine'), el('credits'), el('slots'), el('stats'), el('missions'), el('guide'), el('controls'), el('exitAsk'), el('support'), el('finale'), el('campBoard'), el('book'), el('footGuide'), el('wolfCard')]) o.hidden = o !== which;
    ui.hud.classList.toggle('is-hidden', state === 'menu');
    app.classList.toggle('has-card', which === el('cine') || (which !== null && state !== 'menu'));
    ui.pedals.classList.toggle('is-hidden', mode === 'foot' || which !== null || state === 'menu' || state === 'over');
    ui.footPad.hidden = mode !== 'foot' || which !== null || state === 'menu' || state === 'over' || foot.escaped;
    // With a controller in hand a new screen opens with its main button ready.
    if (which && padUsed) window.setTimeout(padFocus, 0);
  };
  /** The button a screen opens on for a controller, where that is not its first. */
  const OPENS_ON: Partial<Record<string, string>> = { exitAsk: 'btnExitNo', route: 'btnRouteGo', paused: 'btnResume', settings: 'setTabs', controls: 'ctlTabs', book: 'btnBookClose', footGuide: 'btnGuideGo', wolfCard: 'btnWolfGo' };
  const leftOn = new Map<string, HTMLElement>();
  document.addEventListener('focusin', (e) => {
    const root = navRoot();
    if (root?.contains(e.target as Node)) leftOn.set(root.id, e.target as HTMLElement);
  });
  const padFocus = (): void => {
    const root = navRoot();
    if (!root || root.contains(document.activeElement)) return;
    const first = OPENS_ON[root.id];
    const list = navList(root);
    // Back on a screen left a moment ago: where it was left.
    const was = leftOn.get(root.id);
    if (root === ui.menu && was && list.includes(was)) {
      was.focus();
      return;
    }
    const main = first ? (first === 'setTabs' ? el(first).querySelector<HTMLElement>('[aria-selected="true"]') : el(first)) : root === ui.menu ? list.find((b) => b.classList.contains('is-hero')) : list.find((b) => !b.matches('.back-btn, .icon-btn'));
    (main && list.includes(main) ? main : list[0])?.focus();
  };

  /**
   * Keyboard and controller navigation for the menu screens: ↑ ↓ (or the d-pad and stick) move the
   * focus through the visible buttons, Enter (A) chooses, Esc (B) goes back.
   */
  const navScreens = (): HTMLElement[] => [el('sceneChoices'), el('donate'), el('finale'), el('book'), el('footGuide'), el('wolfCard'), el('campBoard'), el('exitAsk'), el('support'), el('controls'), ui.settings, el('slots'), el('missions'), el('stats'), el('guide'), ui.storyPick, ui.maps, ui.garage, el('workshop'), el('route'), ui.paused, ui.over, ui.menu];
  const navRoot = (): HTMLElement | null => navScreens().find((x) => !x.hidden && !x.closest('[hidden]')) ?? null;
  const navList = (root: HTMLElement): HTMLElement[] =>
    Array.from(root.querySelectorAll<HTMLElement>('button, a[href], input[type="range"]')).filter((b) => !(b as HTMLButtonElement).disabled && !b.closest('[hidden]') && b.getClientRects().length > 0);
  const navMove = (dir: number): void => void navGo(0, dir);
  /** Moves the focus to the nearest button that way; up and down wrap round. False when there is none. */
  const navGo = (dx: number, dy: number): boolean => {
    const root = navRoot();
    if (!root) return false;
    const list = navList(root);
    if (!list.length) return false;
    const at = list.indexOf(document.activeElement as HTMLElement);
    let next: HTMLElement | undefined;
    if (at < 0) next = dy < 0 ? list[list.length - 1] : list[0];
    else {
      const boxes: Box[] = list.map((b) => b.getBoundingClientRect());
      const i = nextIn(boxes[at]!, boxes.map((b, k) => (k === at ? { left: 1e6, right: 1e6, top: -1e6, bottom: -1e6 } : b)), dx, dy);
      if (i >= 0) next = list[i];
      else if (dy) next = list[wrapIn(boxes[at]!, boxes, dy)];
    }
    if (!next) return false;
    next.focus();
    next.scrollIntoView({ block: 'nearest' });
    sfx.uiMove();
    haptics.play('move');
    return true;
  };
  const navChoose = (): boolean => {
    const root = navRoot();
    const a = document.activeElement as HTMLElement | null;
    if (!root || !a || !root.contains(a) || a.tagName === 'INPUT') return false;
    haptics.play('choose');
    a.click();
    return true;
  };
  window.addEventListener('keydown', (e) => {
    if (state === 'play' || state === 'countdown') return;
    const side = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!side && e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    const root = navRoot();
    if (!root || root === ui.garage) return;
    // Left and right step a slider, and turn the pages of the guide.
    if (side && (root === el('guide') || (document.activeElement as HTMLInputElement | null)?.type === 'range')) return;
    e.preventDefault();
    if (side) navGo(side, 0);
    else navMove(e.key === 'ArrowUp' ? -1 : 1);
  });
  // Every menu button answers with a sound: a tick when the mouse finds it, a thump when chosen.
  document.addEventListener('pointerover', (e) => {
    const b = (e.target as HTMLElement).closest?.('.menu-item, .menu-mini, .set-tabs button');
    if (b && b !== lastHover && e.pointerType === 'mouse') sfx.uiMove();
    lastHover = b;
  });
  let lastHover: Element | null = null;
  document.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest?.('.menu-item, .menu-mini, .set-tabs button')) sfx.uiSelect();
  });

  const showBeat = (beat: number): void => {
    const go = beat >= 3;
    ui.count.hidden = false;
    ui.count.classList.toggle('is-go', go);
    ui.count.innerHTML = `<span>${go ? 'GO!' : String(3 - beat)}</span>`;
    sfx.beep(go);
    haptics.play(go ? 'go' : 'count');
  };

  const beginCountdown = (): void => {
    state = 'countdown';
    countT = 0;
    countBeat = -1;
    input.clear();
    show(null);
  };

  /** What the player has in hand now: the last thing touched. */
  const deviceNow = (): Device => (padUsed ? glyphFamily() : window.matchMedia('(hover: none)').matches ? 'touch' : 'keys');
  /** A walk has just been set up that the card has not been shown for (going again after a fall does not count). */
  let guideDue = false;
  const drawFootGuide = (): void => {
    const d = deviceNow();
    const place = spot ? app.dataset.spot! : '';
    const list = place ? PLACE_CONTROLS[place]! : CONTROLS.find((g) => g.id === 'foot')!.list;
    const has = { pistol: foot.hasPistol, dog: !!foot3d.hasDog, wolf: !!foot3d.jobs.wolf.woken };
    el('fgTitle').textContent = `${t('Controls')} · ${t(DEVICE_NAMES[d])}`;
    el('fgGoal').textContent = t(questText() ?? '');
    const box = el('fgList');
    box.textContent = '';
    for (const c of cardFor(list, has)) {
      const row = controlRow(c, d);
      if (row) box.append(row);
    }
  };
  /** Puts the card up instead of the count. False when it is not wanted. */
  const showFootGuide = (): boolean => {
    const due = guideDue && mode === 'foot' && inCampaign && save.settings.footGuide;
    guideDue = false;
    if (!due) return false;
    state = 'paused';
    ui.count.hidden = true;
    drawFootGuide();
    show(el('footGuide'));
    return true;
  };
  const closeFootGuide = (): void => {
    if (state !== 'paused' || el('footGuide').hidden) return;
    beginCountdown();
    if (mouse.on || !padUsed) mouse.take(true);
  };

  /** The Free Run road whose real places are built into it now ('' while a story road has its own). */
  let sightsOf = '';
  const start = (): void => {
    sfx.unlock();
    // A road not built yet, or a level (a retry makes it again): behind the dark card.
    if (!veil.on && (mode === 'foot' || renderer.roadDue || (mode === 'free' && sightsOf !== map.id))) veil.cover('', begin);
    else begin();
  };
  const begin = (): void => {
    window.clearTimeout(overTimer);
    window.clearTimeout(bannerTimer);
    ui.banner.hidden = true;
    // Word hunt: today's next letter hides somewhere on this Free Run.
    if (mode === 'free') world.rules = { ...world.rules, letter: huntLetter() ?? undefined };
    world.reset(newSeed());
    renderer.resetRun();
    if (mode === 'free' && sightsOf !== map.id) {
      sightsOf = map.id;
      renderer.setSights([...(map.sights ?? [])]);
    }
    if (mode === 'free') save.last = 'free';
    if (tut.step > 0) endTutorial();
    if (mode === 'free') startTutorial();
    else if (inCampaign) save.last = 'story';
    if (spot) {
      hideComms();
      footIn.reset();
      spot.restart(inCampaign && save.settings.assist);
    } else if (mode === 'foot') {
      // The pistol and its rounds carry over from level to level once Raj has found it.
      foot.hasPistol = inCampaign && save.campaign.flags.includes('pistol');
      foot.mag = foot.hasPistol ? save.campaign.mag ?? 0 : 0;
      foot.ammo = foot.hasPistol ? save.campaign.ammo ?? 0 : 0;
      zVoiceT.length = zLunging.length = 0;
      farT = 9;
      shownAmmo = '';
      // Down part of the way through a mission, he goes in again where he had got to.
      foot.reset(newSeed(), footLevel, foot.level === footLevel && !foot.alive ? foot.tasks.i : 0);
      hideComms();
      storyStripPart.shownCount = '';
      storyStripPart.darkWas = foot.tasks.dark;
      sayStep();
      foot.assist = inCampaign && save.settings.assist;
      foot.weapon = bestWeapon();
      footIn.reset();
      dogHelpPart.lesson = 0;
      const { wolf } = foot3d.jobs;
      const woken = inCampaign && save.campaign.flags.includes('wolf');
      if (wolf.woken && !woken) wolf.charge = 0;
      wolf.woken = woken;
      foot3d.hidePopups();
    }
    overReady = false;
    shownDents = shownScore = shownCombo = shownMeters = -1;
    questDone = false;
    setQuest(questText());
    if (!showFootGuide()) beginCountdown();
  };

  // Quest tracker: one line at the top left that always says what to do now.
  const beaconEl = el('hudBeacon');
  const questEl = el('hudQuest');
  const questTextEl = el('hudQuestText');
  let questDone = false;
  /** The camp side quest being played, if any. */
  let quest: Quest | null = null;
  let questTimer = 0;
  const setQuest = (text: string | null, done = false): void => {
    questEl.hidden = !text || !save.settings.guide;
    questEl.classList.toggle('is-done', done);
    // Full text when it changes, then it dims, and on foot says only what to do, so it stays out of the way.
    questEl.classList.remove('is-quiet');
    window.clearTimeout(questTimer);
    if (text) {
      questTextEl.textContent = t(text);
      questTimer = window.setTimeout(() => {
        questEl.classList.add('is-quiet');
        if (mode === 'foot') questTextEl.textContent = whatToDo(t(text));
      }, 7000);
    }
  };
  /** What the card says when Raj gets out of a level: where he has got to. */
  const footOut = (level: FootLevel): string => level.done ?? ({ flat: 'Out of the flat!', stairwell: 'Down in the lobby!', apartment: 'In the SUV!', gates: 'The generator roars to life!', camp: 'Job done!' })[level.layout as string] ?? 'Back to the SUV!';
  const questText = (): string | null => {
    if (spot) return spot.goal();
    if (mode === 'foot') {
      const n = node();
      if (foot.tasks.step) return foot.tasks.step.goal;
      if (quest) return quest.goal;
      return n && (n.kind === 'foot' || n.kind === 'place') ? n.goal : 'Find the supplies, then get back to the SUV.';
    }
    if (mode === 'story') {
      const n = node();
      if (inCampaign && n && n.kind === 'drive') return n.goal ?? driveGoal(n.place);
      return 'Drive as far as you can. Fuel cans keep you going.';
    }
    const m = save.missions.find((x) => x.progress < x.target);
    return m ? `Mission: ${missionText(m)}` : 'Drive far, dodge potholes, chain near misses for points.';
  };
  /** On foot, the line turns green once everything is found. */
  const updateQuest = (): void => {
    if (mode !== 'foot' || spot || questDone || (!foot.level.goal && !foot.level.killGoal && !foot.tasks.on) || !foot.exitOpen) return;
    questDone = true;
    setQuest(foot.level.out ?? (quest ? quest.doneFlash : { flat: 'Got everything. Out by the front door!', stairwell: 'Down to the lobby!', gates: 'All three. Run to the generator!' }[foot.level.layout as string] ?? 'Got everything. Get back to the SUV!'), true);
    // A fence held: say so where the fight is, not only in the corner.
    if (quest && !foot.level.goal && !foot.tasks.on) flash(quest.doneFlash, 2200);
  };

  const pause = (): void => {
    if (state !== 'play' && state !== 'countdown') return;
    state = 'paused';
    ui.count.hidden = true;
    const n = inCampaign ? node() : undefined;
    el('btnPhoto').hidden = mode === 'foot';
    el('btnRestart').textContent = mode === 'foot' ? 'Restart this stop' : inCampaign ? 'Restart this drive' : 'Restart run';
    el('btnRestartChapter').hidden = !inCampaign || chapterStart() === save.campaign.node;
    el('pauseNote').textContent = inCampaign
      ? `Your story is saved at the start of ${n?.kind === 'drive' ? 'this drive' : 'this stop'}.`
      : '';
    renderSettings();
    show(ui.paused);
    sfx.suspend();
    haptics.stop();
  };

  const resume = (): void => {
    if (state !== 'paused') return;
    sfx.unlock();
    // Always count back in, so the player is ready before the road moves.
    beginCountdown();
  };

  const { closeBook, toggleBook } = questBook({
    get camp() { return camp; },
    get driveMetres() { return driveMetres; },
    get driveOffset() { return driveOffset; },
    fmt,
    foot,
    footIn,
    haptics,
    get hoursLeft() { return hoursLeft; },
    get inCampaign() { return inCampaign; },
    input,
    get mode() { return mode; },
    get node() { return node; },
    get quest() { return quest; },
    get questDone() { return questDone; },
    questEl,
    questText,
    questTextEl,
    resume,
    get roadKm() { return roadKm; },
    get setBoard() { return setBoard; },
    setQuest,
    show,
    get spot() { return spot; },
    get state() { return state; },
    set state(v) { state = v; },
    world,
  });
  const milestone = (m: number): void => {
    flash(`${formatDistance(m)}!`, 1700);
    sfx.horn();
  };

  // Achievements: unlocked from the save after each run, or by a feat; a toast shows each new one.
  const achQueue: Array<{ name: string; desc: string }> = [];
  let achShowing = false;
  const nextAch = (): void => {
    const a = achQueue.shift();
    const box = el('achToast');
    if (!a) {
      achShowing = false;
      box.hidden = true;
      return;
    }
    achShowing = true;
    el('achName').textContent = a.name;
    el('achDesc').textContent = a.desc;
    box.hidden = false;
    lane.now();
    replay(box, 'is-in');
    sfx.ding(3);
    window.setTimeout(nextAch, 3200);
  };
  const achieve = (feat?: Feat): void => {
    const got = unlock(save, feat);
    if (!got.length) return;
    store.save(save);
    achQueue.push(...got);
    if (!achShowing) nextAch();
  };
  const gameOver = (): void => {
    state = 'over';
    if (mode === 'foot') hideComms();
    for (const x of document.querySelectorAll<HTMLElement>('.stats-extra')) x.hidden = true;
    el('btnCredits').hidden = true;
    const d = world.dist;
    const score = world.score;
    const story = mode !== 'free';
    // Every Free Run pays something for the distance, so even a short run moves you toward the next ride.
    const distBonus = story ? 0 : Math.floor(d / B.distanceCoinMetres);
    const isBest = !story && score > save.bestScore;
    // Best distance on this road, for the report card (kept in the record older saves used for a ghost).
    const prevBestDist = mode === 'free' ? (save.ghosts[map.id]?.d ?? 0) : 0;
    save.runs++;
    if (isBest) save.bestScore = score;
    const tot = save.totals;
    if (mode === 'foot') tot.kills += foot.kills;
    else {
      tot.dist += d;
      tot.coins += world.coinCount + distBonus;
      tot.kills += world.kills;
      tot.nearMisses += world.nearMisses;
    }
    achieve(mode === 'story' && world.endReason === 'arrived' && world.firstDentAt < 0 ? 'untouched' : undefined);
    if (mode === 'foot') {
      // Escaping keeps the scrap and adds a bonus; going down still keeps half of it.
      save.scrap += foot.escaped ? foot.scrap + 15 : Math.floor(foot.scrap / 2);
      if (inCampaign) save.campaign.kills += foot.kills;
      // Rounds spent or found count only if Raj got out; going down puts him back as he went in.
      if (inCampaign && foot.escaped && foot.hasPistol) {
        save.campaign.mag = foot.mag;
        save.campaign.ammo = foot.ammo;
      }
    } else if (story) {
      save.scrap += world.coinCount;
    } else {
      save.points += score;
      save.coins += world.coinCount + distBonus;
      save.bestByMap[map.id] = Math.max(save.bestByMap[map.id] ?? 0, score);
      if (d > save.bestDistance) save.bestDistance = d;
      if (d > prevBestDist) save.ghosts[map.id] = { d, l: '' };
    }
    store.save(save);
    ui.overDist.textContent = formatDistance(d);
    ui.overScore.textContent = score.toLocaleString('en-IN');
    ui.overNear.textContent = String(world.nearMisses);
    ui.overCombo.textContent = world.bestCombo > 1 ? `×${world.bestCombo}` : String(world.bestCombo);
    ui.overBest.textContent = `Best score: ${save.bestScore.toLocaleString('en-IN')} · Best distance: ${formatDistance(save.bestDistance)}`;
    if (mode === 'free') {
      const run = {
        dist: d, nearMisses: world.nearMisses, bestCombo: world.bestCombo, coins: world.coinCount,
        cleanDist: world.firstDentAt < 0 ? d : world.firstDentAt, powers: world.powersTaken, kills: world.kills, map: map.id,
      };
      const done: string[] = [];
      let pay = 0;
      for (const m of save.missions) {
        if (addRun(m, run)) {
          pay += m.reward;
          save.missionLevel++;
          done.push(`${missionText(m)} (+${fmt(m.reward)})`);
          // Every third mission finishes a set, for a bonus.
          if (save.missionLevel % MISSION_SET === 0) {
            pay += SET_BONUS;
            done.push(`Mission set ${save.missionLevel / MISSION_SET} complete (+${fmt(SET_BONUS)})`);
          }
        }
      }
      const dm = save.daily.mission;
      if (dm && !save.daily.done && addRun(dm, run)) {
        save.daily.done = true;
        pay += dm.reward;
        done.push(`Daily challenge: ${missionText(dm)} (+${fmt(dm.reward)})`);
      }
      save.coins += pay;
      refreshGoals();
      store.save(save);
      if (done.length) {
        ui.overBest.textContent = `Mission done! ${done.join(' · ')}`;
        sfx.ding(3);
      } else {
        // The closest mission, so there is always a next thing to go for.
        const next = [...save.missions].sort((a, b) => b.progress / b.target - a.progress / a.target)[0];
        if (next) ui.overBest.textContent = `Next mission: ${missionText(next)} · ${fmt(next.progress)} of ${fmt(next.target)}`;
      }
    }
    ui.overBadge.hidden = !isBest;
    ui.overTitle.textContent = story
      ? (world.endReason === 'fuel' ? 'Out of fuel!' : 'The SUV is wrecked!')
      : isBest ? 'New record!' : map.dead ? 'The SUV is wrecked!' : `${vehicle.id === 'auto' ? 'Auto' : vehicle.name} broke down!`;
    const earned: string[] = [];
    if (story) {
      earned.push(`${countOf(world.kills, 'zombie')} knocked down`);
      if (world.coinCount > 0) earned.push(`+${fmt(world.coinCount)} scrap`);
    } else {
      if (map.dead && world.kills > 0) earned.push(`${countOf(world.kills, 'zombie')} knocked down`);
      if (world.coinCount + distBonus > 0) earned.push(`+${fmt(world.coinCount + distBonus)} coins (${fmt(distBonus)} for distance)`);
      if (score > 0) earned.push(`+${fmt(score)} points for Story Mode`);
    }
    // Free Run: the player level, and a report card on the run.
    const gradeEl = el('overGrade');
    gradeEl.hidden = mode !== 'free';
    if (mode === 'free') {
      save.freeDist += d;
      const lv = levelFor(save.freeDist).level;
      while (save.level < lv) {
        save.level++;
        const pay = levelReward(save.level);
        save.coins += pay;
        earned.push(`Level ${save.level}! +${fmt(pay)} coins`);
        // Every fifth level gives the next paint free.
        if (save.level % 5 === 0) {
          const p = RIDE_PAINTS.find((x) => x.price >= 0 && !save.ridePaints.includes(x.id));
          if (p) {
            save.ridePaints.push(p.id);
            earned.push(`${p.name} paint unlocked`);
          }
        }
      }
      // Secret goals: each found one gives a paint you can't buy.
      const sr = { bestCombo: world.bestCombo, fares: world.faresDone, cleanDist: world.firstDentAt < 0 ? d : world.firstDentAt, dist: d, abilities: world.abilitiesUsed, kills: world.kills };
      for (const sec of SECRETS) {
        if (save.secrets.includes(sec.id) || !sec.test(sr)) continue;
        save.secrets.push(sec.id);
        if (!save.ridePaints.includes(sec.paint)) save.ridePaints.push(sec.paint);
        earned.push(`Secret found: ${sec.name}! ${RIDE_PAINTS.find((x) => x.id === sec.paint)?.name ?? ''} paint unlocked`);
        sfx.ding(5);
      }
      store.save(save);
      const card = reportCard({
        dist: d, best: prevBestDist, nearMisses: world.nearMisses, bestCombo: world.bestCombo,
        cleanDist: world.firstDentAt < 0 ? d : world.firstDentAt, coins: world.coinCount, fares: world.faresDone, abilities: world.abilitiesUsed, kills: world.kills,
      });
      gradeEl.innerHTML = '<span class="grade-letter"></span><span class="grade-notes"></span>';
      gradeEl.querySelector('.grade-letter')!.textContent = card.grade;
      gradeEl.querySelector('.grade-notes')!.textContent = card.notes.map((n) => t(n)).join(' · ');
      gradeEl.dataset.grade = card.grade;
    }
    ui.overEarned.textContent = earned.join(' · ');
    const labels = mode === 'foot' ? ['You found', 'Zombies', 'Health', 'Scrap'] : ['You drove', 'Score', 'Near misses', 'Best combo'];
    ['overFinalLabel', 'overL1', 'overL2', 'overL3'].forEach((id, i) => (el(id).textContent = labels[i]!));
    ui.btnAgain.textContent = mode === 'foot' ? 'Go in again' : 'Drive again';
    if (mode === 'foot') {
      const q = foot.tasks;
      if (q.on) el('overFinalLabel').textContent = 'You did';
      ui.overDist.textContent = q.on ? `${q.i} of ${q.steps.length} jobs` : foot.level.goal ? `${Math.min(foot.found, foot.level.goal)} of ${foot.level.goal} supplies` : 'On the stairs';
      ui.overScore.textContent = String(foot.kills);
      ui.overNear.textContent = `${Math.round(foot.hp)}%`;
      ui.overCombo.textContent = String(foot.scrap);
      ui.overBadge.hidden = true;
      ui.overBest.textContent = '';
      ui.overTitle.textContent = foot.escaped ? footOut(foot.level) : 'Raj is down. Tanvi pulls him out.';
      ui.overEarned.textContent = foot.escaped ? `+${foot.scrap + 15} scrap (+15 for getting out)` : `+${Math.floor(foot.scrap / 2)} scrap`;
    }
    overAction = 'again';
    if (inCampaign) campaignOver();
    renderWallet();
    overTimer = window.setTimeout(() => {
      overReady = true;
      show(ui.over);
      ui.btnAgain.focus({ preventScroll: true });
    }, mode === 'foot' && foot.escaped ? 250 : 1300);
  };

  // First-time tips: shown once each, tap to close.
  const TIPS: Record<string, [string, string]> = {
    route: ['The road to the camp', 'Each stop is a drive or a stop on foot. Fuel carries over between drives, so grab cans on the road.'],
    drive: ['Driving the SUV', 'Ram zombies with the bumper, but every ram wears it down. Red cans refill the tank; an empty tank ends the drive. The roof gun fires by itself.'],
    climb: ['Up the relay tower', 'Climb with %walk%, and stand still by a dead relay box to mend it. When the wind howls, let go and hold on. %act% jumps a gap.'],
    lamp: ['The old lamp', 'Turn the light with %walk%, left and right; up and down reaches further out or closer in. A boat follows a light that stays close to her bow. %act% pumps.'],
    rope: ['Out on the wire', 'Crank yourself along with %walk%, and lean left and right against the swing. Wind takes your grip, and a pylon has to be passed hanging straight. %act% steps across and hits.'],
    foot: ['On foot', 'Walk with %walk%. %swing% hits the nearest zombie, %dodge% hops out of a lunge. Stand next to a crate to search it.'],
    sleepers: ['They sleep standing up', 'Running wakes them, and so does a fight close by. Walk softly: push the stick only half way, or sneak with %sneak%.'],
    sneak: ['It has not seen you', 'Go low with %sneak% and come up from behind: one blow is enough, and quiet. %stone% throws a stone, and they go to look.'],
    dog: ['Send Sheru', '%dog% sends him at the nearest of them, and he hangs on. With nobody about he fetches from the boxes close by, or leads the way.'],
    carry: ['Both hands full', 'You are slower with a load. Swinging or dodging puts it down where you stand; step back to it to pick it up.'],
    escort: ['Somebody is with you', 'They stop and crouch when one of them comes near. Clear the way, and don’t run too far ahead.'],
    lure: ['Listen to that', 'The dead walk to the loudest thing they can hear. While it rings, they leave you alone.'],
    shop: ["Tanvi's workshop", 'Free Run points and Story scrap buy upgrades. They last for the whole story, so drive Free Run to earn more points.'],
  };
  /** The keys and buttons in a tip, for what the player has in hand. */
  const TIP_KEYS: Record<string, [keys: string, pad: string, touch: string]> = {
    walk: ['[W] [A] [S] [D]', '{lstick}', 'your left thumb'], act: ['[Space]', '{x}', 'The big button'], swing: ['[Space]', '{x}', 'Swing'], dodge: ['[Shift]', '{a}', 'Dodge'],
    sneak: ['[X]', '{b}', 'Sneak'], stone: ['[G]', '{lb}', 'Throw'], dog: ['[T]', '{y}', "Sheru's button"],
  };
  let tipTimer = 0;
  const tipEl = el('tip');
  const hideTip = (): void => {
    tipEl.hidden = true;
    window.clearTimeout(tipTimer);
  };
  tipEl.addEventListener('click', hideTip);
  const tip = (id: keyof typeof TIPS & string): void => {
    if (save.tips.includes(id)) return;
    save.tips.push(id);
    store.save(save);
    el('tipTitle').textContent = TIPS[id]![0];
    const d = deviceNow();
    writeHow(el('tipText'), t(TIPS[id]![1]).replace(/%(\w+)%/g, (_, k: string) => TIP_KEYS[k]![d === 'keys' ? 0 : d === 'touch' ? 2 : 1]), d);
    tipEl.hidden = false;
    lane.now();
    window.clearTimeout(tipTimer);
    tipTimer = window.setTimeout(hideTip, 7500);
  };

  /** Something the player must know, whatever they are doing: up until it is tapped, or a good while. */
  const notice = (title: string, text: string): void => {
    el('tipTitle').textContent = t(title);
    el('tipText').textContent = t(text);
    tipEl.hidden = false;
    lane.now();
    window.clearTimeout(tipTimer);
    tipTimer = window.setTimeout(hideTip, 20_000);
  };
  /** Progress that does not reach the disk is lost on closing: say so at once, and again every ten minutes. */
  let saveWarned = -Infinity;
  const watchSave = (): void => {
    if (!store.failing || performance.now() - saveWarned < 600_000) return;
    saveWarned = performance.now();
    notice('Your progress is not being saved', 'This phone or browser has no room left, or does not let the game save. Free some space, or keep your save as a file: Settings, Your save, Export.');
  };

  // Story campaign.
  const camp = (): CampId | null => (isCampId(save.campaign.camp) ? save.campaign.camp : null);
  const nodes = (): CampaignNode[] => campaignNodes(camp());
  const node = (): CampaignNode | undefined => nodes()[save.campaign.node];
  /** Hours left on the 72-hour clock, from what has been done so far. */
  const hoursLeftAt = (index: number): number => Math.max(3, Math.round(72 - hoursUsed(campaignNodes(camp()).slice(0, index) as Array<{ kind: string; km?: number }>)));
  const hoursLeft = (): number => Math.max(3, Math.round(72 - hoursUsed(campaignNodes(camp()).slice(0, save.campaign.node) as Array<{ kind: string; km?: number }>)));
  let lastRouteNode = -1;
  /** The first node of the chapter the story is in now. */
  const chapterStart = (): number => {
    const c = camp();
    const num = chapterAt(c, save.campaign.node)[0];
    let i = save.campaign.node;
    while (i > 0 && chapterAt(c, i - 1)[0] === num) i--;
    return i;
  };
  const kmLeft = (): number => {
    const c = camp();
    if (!c) return 0;
    const n = node();
    const done = kmDone(c, save.campaign.node) + (n?.kind === 'drive' && state !== 'menu' ? Math.min(1, (world.dist + driveOffset) / driveMetres(n)) * n.km : 0);
    return Math.max(0, Math.round(routeKm(c) - done));
  };
  const storyStripPart = storyStrip({
    app,
    get bannerTimer() { return bannerTimer; },
    set bannerTimer(v) { bannerTimer = v; },
    get checkpoint() { return checkpoint; },
    countOf,
    get driveOffset() { return driveOffset; },
    feelPiece,
    fmt,
    foot,
    foot3d,
    footOut,
    haptics,
    kmLeft,
    get mode() { return mode; },
    node,
    nodes,
    get overAction() { return overAction; },
    set overAction(v) { overAction = v; },
    get quest() { return quest; },
    get renderer() { return renderer; },
    replay,
    get road() { return road; },
    set road(v) { road = v; },
    get setMode() { return setMode; },
    setQuest,
    get state() { return state; },
    tip,
    tipEl,
    updateQuest,
    world,
  });
  const { bark, campaignOver, commsEl, driveMetres, flash, heard, hideComms, lane, nextDrive, noiseEl, noiseFill, runStrip, sayStep, showCityCard, showRoad, updateBeats, updateTasks } = storyStripPart;
  // Scene player: one line at a time, typed out; a tap finishes the line, the next tap goes on.
  // The scene is staged in 3D behind the dialogue.
  const sc = {
    root: el('scene'), chapter: el('sceneChapter'), chNum: el('sceneChNum'), chTitle: el('sceneChTitle'), place: el('scenePlace'),
    panel: el('scenePanel'), portrait: el('scenePortrait'), who: el('sceneWho'), line: el('sceneLine'), choices: el('sceneChoices'), tap: el('sceneTap'),
    log: el('sceneLog'), logList: el('sceneLogList'),
  };
  let sceneLines: Line[] = [];
  let sceneI = 0;
  let sceneChoice: Scene['choice'] | undefined;
  let sceneDone: (() => void) | null = null;
  let sceneLock = 0;
  let staged = false;
  /** The camp set is drawn behind the notice board. */
  let boardStaged = false;
  let lastShot: Shot | null = null;
  /** The line being typed: its text and when typing started. */
  let typing: { text: string; at: number } | null = null;
  /** Lines already shown, for the log. */
  const sceneLog: Array<{ who: string; text: string }> = [];
  let typedN = -1;
  const typeTick = (): void => {
    if (!typing) return;
    const n = typedChars(typing.text, (performance.now() - typing.at) / 1000);
    // Only touch the DOM when another letter shows: each write restyles and relays the box.
    if (n !== typedN) {
      typedN = n;
      sc.line.textContent = typing.text.slice(0, n);
    }
    if (n >= typing.text.length) {
      typing = null;
      return;
    }
    requestAnimationFrame(typeTick);
  };
  let shownFace = '';
  const finishTyping = (): void => {
    if (!typing) return;
    sc.line.textContent = typing.text;
    typing = null;
  };
  const showLine = (l: Line): void => {
    const narr = l.who === 'narrator';
    const mood = moodOf(l);
    sc.panel.classList.toggle('is-narrator', narr);
    sc.panel.classList.toggle('is-radio', l.who === 'kavita' || l.who === 'alert');
    sc.panel.dataset.mood = mood;
    sc.panel.style.setProperty('--who', SPEAKER_COLOUR[l.who]);
    // The same speaker twice running keeps the portrait already drawn.
    const face = narr ? '' : `${l.who}|${l.name ?? ''}`;
    if (face !== shownFace) {
      shownFace = face;
      sc.portrait.innerHTML = narr ? '' : portrait(l.who, l.name);
    }
    sc.portrait.hidden = narr;
    const name = l.who === 'survivor' ? l.name ?? '' : SPEAKER_NAMES[l.who];
    sc.who.textContent = name;
    sceneLog.push({ who: name, text: l.text });
    if (l.beat && (BEATS[l.beat] as Blocking).phone === 'rings') {
      sfx.alarm();
      haptics.play('phone');
    }
    if (!sfx.say(l) && l.who === 'sheru') sfx.bark();
    sfx.prepare(sceneLines[sceneI + 1]);
    if (sceneLog.length > 60) sceneLog.shift();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // How far down the picture is free, with all of the line in the box: the shot is framed in that.
    sc.line.textContent = l.text;
    const freeTo = sc.panel.offsetTop > 0 || sc.panel.offsetHeight > 0 ? sc.panel.getBoundingClientRect().top / Math.max(1, app.clientHeight) : 1;
    if (reduce) {
      typing = null;
    } else {
      sc.line.textContent = '';
      typedN = 0;
      typing = { text: l.text, at: performance.now() };
      requestAnimationFrame(typeTick);
    }
    replay(sc.panel, 'is-in');
    sceneLock = performance.now() + 180;
    if (staged) {
      // An arrival or an action reads only with the body in frame, so those lines never get a close-up.
      let shot = pickShot(sceneI, l.who, mood, lastShot);
      if (l.enter) shot = 'wide';
      else if (l.act && (shot === 'close' || shot === 'ots')) shot = 'two';
      lastShot = shot;
      stage.framed(freeTo);
      stage.speak(l.who, mood, shot, l.act, l.text, l.beat, l.name);
    }
  };
  /** The last drive before this stop, for the light of a staged scene. */
  const lastDriveTime = (): DriveNode['time'] | null => {
    const list = nodes();
    for (let i = Math.min(save.campaign.node, list.length) - 1; i >= 0; i--) if (list[i]!.kind === 'drive') return (list[i] as DriveNode).time;
    return null;
  };
  /** The country the family is driving through now: the last drive's theme, as a region. */
  const lastRegion = (): Region | undefined => {
    const list = nodes();
    for (let i = Math.min(save.campaign.node, list.length) - 1; i >= 0; i--) {
      const n = list[i]!;
      if (n.kind === 'drive') return n.theme === 'highway' ? 'deccan' : n.theme;
    }
    return undefined;
  };
  const playScene = (scene: Scene, chapter: [number, string] | undefined, place: string, done: () => void): void => {
    veil.cover(place, () => setScene(scene, chapter, place, done), () => {
      if (sceneDone === done && sceneLines.length) showLine(sceneLines[0]!);
    });
  };
  const setScene = (scene: Scene, chapter: [number, string] | undefined, place: string, done: () => void): void => {
    const flags = save.campaign.flags;
    const c = camp();
    staged = true;
    // The story's first scenes are indoors, in Raj's own building; later a garage is a workshop.
    const indoor = scene.bg === 'building' ? 'landing' : scene.bg === 'garage' ? (c ? 'workshop' : 'basement') : scene.bg === 'night' && !c ? 'home' : undefined;
    sceneBgNow = scene.bg;
    const list = nodes();
    const before = list.slice(0, save.campaign.node + 1);
    const dog = before.some((n) => n.kind === 'scene' && n.scene.lines.some((l) => l.who === 'sheru'));
    const surv = scene.lines.find((l) => l.who === 'survivor')?.name ?? null;
    stage.resize(app.clientWidth, app.clientHeight);
    dip();
    stage.build(scene.bg, scene.time ?? stageTime(scene.bg, lastDriveTime()), { dog, survivor: surv, crew: save.campaign.helpers, crewNames: save.campaign.crew, paint: paintColour(save.paint), place, region: lastRegion(), indoor, enters: scene.lines.some((l) => l.enter && l.who === 'survivor'), outside: chapter?.[0] === 6, after: cameOut(list), company: scene.company, beats: beatsIn(scene, save.campaign.flags) });
    lastShot = null;
    sc.chapter.hidden = !chapter;
    if (chapter) {
      sc.chNum.textContent = `Chapter ${chapter[0]}`;
      sc.chTitle.textContent = chapter[1];
      replay(sc.chapter, 'is-in');
    }
    sc.place.textContent = place;
    sc.choices.hidden = true;
    sc.tap.hidden = false;
    sc.log.hidden = true;
    sceneLines = visibleLines(scene.lines, flags);
    sceneChoice = scene.choice;
    sceneI = 0;
    sceneDone = done;
    state = 'menu';
    // The first line is said once the place is on screen (see playScene).
    sc.line.textContent = '';
    typing = null;
    sceneLock = Infinity;
    show(sc.root);
  };
  const endScene = (): void => {
    if (!sceneDone) return;
    const done = sceneDone;
    sceneDone = null;
    softCut(() => closeScene(done));
  };
  const closeScene = (done: () => void): void => {
    typing = null;
    sfx.hush();
    if (staged) {
      stage.dispose();
      staged = false;
    }
    done();
  };
  const showChoices = (): void => {
    const ch = sceneChoice!;
    sceneChoice = undefined;
    sc.choices.textContent = '';
    sc.tap.hidden = true;
    const prompt = document.createElement('p');
    prompt.className = 'sc-prompt';
    prompt.textContent = ch.prompt;
    sc.choices.appendChild(prompt);
    for (const o of ch.options.filter((op) => flagsAllow(op, save.campaign.flags))) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sc-choice';
      const cant = (o.scrap ?? 0) < 0 && save.scrap < -(o.scrap ?? 0);
      b.disabled = cant;
      b.textContent = cant ? `${o.label} (not enough scrap)` : o.label;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const cpg = save.campaign;
        if (o.helper) cpg.helpers++;
        if (o.crew && !cpg.crew.includes(o.crew)) cpg.crew.push(o.crew);
        if (o.kind) cpg.kindness++;
        if (o.fuel) cpg.fuel = Math.max(0.2, Math.min(1, cpg.fuel + o.fuel));
        if (o.scrap) save.scrap = Math.max(0, save.scrap + o.scrap);
        for (const f of [...(o.flag ? [o.flag] : []), ...(o.flags ?? [])]) if (!cpg.flags.includes(f)) cpg.flags.push(f);
        if (o.road) cpg.road = o.road;
        if (o.morale) cpg.morale = Math.max(0, Math.min(100, cpg.morale + o.morale));
        if (o.fix) cpg.parts = [];
        if (o.noise) cpg.noisy = true;
        store.save(save);
        sfx.ding(2);
        sc.choices.hidden = true;
        sc.tap.hidden = false;
        sceneLines = visibleLines(o.reply, cpg.flags);
        sceneI = 0;
        showLine(sceneLines[0]!);
      });
      sc.choices.appendChild(b);
    }
    sc.choices.hidden = false;
  };
  const nextLine = (): void => {
    if (!sc.choices.hidden || !sc.log.hidden || performance.now() < sceneLock) return;
    if (typing) {
      finishTyping();
      return;
    }
    sfx.swish();
    sceneI++;
    if (sceneI < sceneLines.length) showLine(sceneLines[sceneI]!);
    else if (sceneChoice) showChoices();
    else endScene();
  };
  sc.root.addEventListener('click', nextLine);
  el('btnSceneSkip').addEventListener('click', (e) => {
    e.stopPropagation();
    if (!sc.choices.hidden) return;
    sc.log.hidden = true;
    if (sceneChoice) {
      sceneI = sceneLines.length - 1;
      showLine(sceneLines[sceneI]!);
      sfx.hush();
      finishTyping();
      showChoices();
    } else endScene();
  });
  // The log: every line said so far, newest at the bottom.
  el('btnSceneLog').addEventListener('click', (e) => {
    e.stopPropagation();
    finishTyping();
    sc.logList.textContent = '';
    for (const r of sceneLog) {
      const li = document.createElement('li');
      if (r.who) {
        const b = document.createElement('b');
        b.textContent = `${r.who}: `;
        li.appendChild(b);
      }
      li.appendChild(document.createTextNode(r.text));
      sc.logList.appendChild(li);
    }
    sc.log.hidden = false;
    sc.logList.scrollTop = sc.logList.scrollHeight;
  });
  sc.log.addEventListener('click', (e) => {
    e.stopPropagation();
    sc.log.hidden = true;
  });

  const routeMapPart = routeMap({
    get advance() { return advance; },
    camp,
    flash,
    fmt,
    hoursLeft,
    hoursLeftAt,
    kmLeft,
    get lastRouteNode() { return lastRouteNode; },
    set lastRouteNode(v) { lastRouteNode = v; },
    node,
    get openWorkshop() { return openWorkshop; },
    get playCine() { return playCine; },
    get runNode() { return runNode; },
    get runSpot() { return runSpot; },
    get shopReturn() { return shopReturn; },
    set shopReturn(v) { shopReturn = v; },
    show,
    get startDrive() { return startDrive; },
    get startFoot() { return startFoot; },
    get state() { return state; },
    set state(v) { state = v; },
    tip,
    get toMenu() { return toMenu; },
  });
  const { openRoute } = routeMapPart;
  /** Halfway checkpoint on long drives: metres already behind us after a retry, and the save point. */
  let driveOffset = 0;
  let checkpoint: { at: number; fuel: number; passed: boolean } | null = null;
  /** The real places on this drive (bridges, gantries, arches), built into the road ahead. */
  let driveSights: RouteSight[] = [];
  const placeSights = (full: number, offset: number): void => {
    // Each place stands a little ahead of where its lines are said; any already passed, or too
    // close to appear without popping in, is left out.
    const list = driveSights.map((r) => ({ kind: r.kind, sign: r.sign, from: r.at * full - offset + 60 })).filter((x) => x.from > 140);
    sightsOf = '';
    renderer.setSights(list);
  };
  const startDrive = (picked: DriveNode): void => veil.cover(picked.place, () => setDrive(picked));
  const setDrive = (picked: DriveNode): void => {
    // After the short-cut fork, the next drive is busier and shorter, or quieter and longer.
    const n = forkDrive(picked, save.campaign.road);
    driveNight = n.time === 'night';
    showRoad(n);
    driveOffset = 0;
    inCampaign = true;
    renderer.setPassengers(save.campaign.helpers, !!n.alone);
    const startFuel = Math.max(save.campaign.fuel, 0.6);
    if (save.campaign.fuel < 0.6) flash('Tanvi siphons fuel from a wreck', 2400);
    // A full tank covers one whole drive (more with the tank upgrade); cans and pumps cover the rest.
    const rules = storyRules(save.upgrades);
    const goal = driveMetres(n);
    checkpoint = goal >= CHECKPOINT_MIN ? { at: Math.round(goal / 2), fuel: startFuel, passed: false } : null;
    const cpg = save.campaign;
    world.configure(storyVehicle(save.upgrades), road.laneCount, road.mix, {
      ...rules, tank: rules.tank * (goal / 1100), goal, startFuel,
      road: true, parts: cpg.parts, noise: cpg.noisy ? 0.6 : 0, morale: cpg.morale, assist: save.settings.assist,
    });
    cpg.noisy = false;
    // The last two drives: the camp's beacon turns on the horizon, its beam sweeping over the road.
    const drives = roadDrives(nodes());
    const di = drives.findIndex((x) => x.place === picked.place);
    beaconOn = di >= 0 && di >= drives.length - 2;
    renderer.setBeacon(beaconOn, goal);
    storyStripPart.roadBarks = 0;
    if (cpg.parts.length) flash(`Still broken: ${cpg.parts.map((p) => PART_NAMES[p]).join(', ')}`, 2600);
    buildDents();
    ui.hudLabel.textContent = n.alone === 'out' ? 'To the siren' : 'To the camp';
    start();
    tip('drive');
    if (save.campaign.fuel >= 0.6) flash(`${n.place}${save.campaign.road === 'short' ? ' · short cut' : ''} · ${n.km} km`, 2400);
    const c = camp();
    hideComms();
    storyStripPart.commsT = 2.6;
    if (c) {
      storyStripPart.allBeats = driveBeats({
        camp: c, place: n.place, theme: n.theme, time: n.time, crew: save.campaign.crew,
        radio: chapterAt(c, save.campaign.node)[0] < 5, seed: save.campaign.node * 3 + save.campaign.crew.length, alone: n.alone,
      });
      storyStripPart.beats = [...storyStripPart.allBeats];
      renderer.readyPieces(storyStripPart.allBeats.flatMap((b) => (b.fx ? [b.fx] : [])));
      driveSights = routeSights(c, n.place);
    } else {
      storyStripPart.allBeats = [];
      driveSights = [];
    }
    placeSights(goal, 0);
  };
  const startFoot = (n: FootNode): void => {
    runFoot(stopLevel(n, chapterAt(camp(), save.campaign.node)[0], save.campaign.helpers), n.goal, n.label);
  };
  /** Raj on foot in `level`, with `goal` as the objective. */
  const runFoot = (level: FootLevel, goal: string, label?: string): void => veil.cover(goal, () => setFoot(level, label), () => {
    if (!el('footGuide').hidden) return;
    flash(goal, 3200);
    tip('foot');
  });
  /** One of the places with rules and a picture of its own, in place of a level. */
  const runSpot = (id: PlaceId, goal: string, label: string): void => veil.cover(goal, () => {
    closeSpot();
    inCampaign = true;
    const look = { low: save.settings.graphics === 'low', weapon: bestWeapon(), wear: wearNow() };
    const on: PlaceStage = {
      sfx, haptics,
      say: (lines) => {
        // What was still waiting to be said is behind him by now.
        storyStripPart.beatQueue = lines.map((line) => ({ line, at: 0 }));
        if (commsEl.hidden) storyStripPart.commsT = 0.6;
      },
      flash: (text, ms) => flash(t(text), ms),
      button: (word) => byHand(`Press ${GLYPHS[glyphFamily()].x}`, `Tap ${word}`, 'Press Space'),
    };
    const { webgl } = renderer;
    spot = {
      tower: () => new TowerPlay(new TowerScene(webgl, look), on),
      lamp: () => new LampPlay(new LampScene(webgl, look), on),
      rope: () => new RopePlay(new RopeScene(webgl, look), on),
    }[id]();
    spot.scene.resize(app.clientWidth, app.clientHeight);
    setMode('foot');
    app.classList.add('is-spot');
    app.dataset.spot = id;
    barWords(PLACES[id].bars);
    el('footHint').textContent = t(PLACES[id].hint);
    attackWord(PLACES[id].word);
    ui.hudLabel.textContent = label;
    guideDue = true;
    start();
  }, () => {
    if (!el('footGuide').hidden) return;
    flash(goal, 3200);
    tip(PLACES[id].tip);
  });
  /** What the big button does here, on it and for screen readers. */
  const attackWord = (word: string): void => {
    const at = el('attackWord');
    if (at.textContent === t(word)) return;
    at.textContent = t(word);
    el('btnAttack').setAttribute('aria-label', t(word));
  };
  /** What the two bars at the top are called here. */
  const barWords = (words: readonly [string, string]): void => {
    for (const [i, bar] of [ui.hudHp, staBar].entries()) {
      bar.querySelector('.fuel-label')!.textContent = t(words[i]!);
      bar.setAttribute('aria-label', t(words[i]!));
    }
  };
  const closeSpot = (): void => {
    if (!spot) return;
    spot.scene.dispose();
    spot = null;
    app.classList.remove('is-spot', 'can-act');
    delete app.dataset.spot;
    barWords(PLACES.tower.bars);
    el('footHint').textContent = t('Drag here to walk');
    attackWord('Swing');
    gaugeEl.hidden = true;
    shownMeters = shownCoins = -1;
    shownTally = '';
  };
  const bestWeapon = (): 'bat' | 'machete' | 'axe' => (save.weapons.includes('axe') ? 'axe' : save.weapons.includes('machete') ? 'machete' : 'bat');
  /** Clothes get dustier, then torn, chapter by chapter (6 chapters). */
  const wearNow = (): number => Math.min(1, Math.max(0, (chapterAt(camp(), save.campaign.node)[0] - 1) / 5));
  const setFoot = (level: FootLevel, label?: string): void => {
    closeSpot();
    inCampaign = true;
    footLevel = level;
    setMode('foot');
    foot3d.paint = paintColour(save.paint);
    foot3d.survivors = save.campaign.helpers;
    foot3d.setWear(wearNow(), footLevel.layout === 'flat');
    guideDue = true;
    ui.hudLabel.textContent = label ?? { apartment: 'Found', pump: 'Fuel cans', mall: 'Supplies', gates: 'Parts', roadblock: 'Jacks', flat: 'Grabbed', stairwell: 'Floor', camp: 'Found', temple: 'Found', falls: 'Found', shore: 'Found' }[footLevel.layout as string] ?? 'Found';
    start();
  };

  const cinePlayerPart = cinePlayer({
    app,
    get bannerTimer() { return bannerTimer; },
    camp,
    cine,
    dip,
    get film() { return film; },
    set film(v) { film = v; },
    foot,
    foot3d,
    haptics,
    hideTip,
    get renderer() { return renderer; },
    show,
    get state() { return state; },
    set state(v) { state = v; },
    veil,
    wearNow,
  });
  const { cineCaptions, cinePhone, endCine, playCine, rollFilm } = cinePlayerPart;
  const { creditsPart, endCredits, rollCredits, showFinale } = finale({
    show,
    get state() { return state; },
    set state(v) { state = v; },
    get toMenu() { return toMenu; },
  });
  /**
   * First Free Run: three short steps (steer, boost and brake, near misses). Nothing can dent the
   * ride until the player has steered and used the pedals, then the tips get out of the way.
   */
  const tutEl = el('tutorial');
  const tut = { step: 0, t: 0 };
  const TUT: Array<[string, () => string]> = [
    ['1 of 3 · Steer', () => byHand('Left stick or d-pad to change lanes', save.settings.steerWith === 'arrows' ? 'Press the arrows to change lanes' : 'Swipe, or tap a side of the road, to change lanes', '← → to change lanes')],
    ['2 of 3 · Speed', () => byHand(`Hold ${GLYPHS[glyphFamily()].rt} to go faster, ${GLYPHS[glyphFamily()].lt} to slow down`, 'Hold Boost to go faster, Brake to slow down', '↑ to go faster, ↓ to slow down')],
    ['3 of 3 · Near misses', () => 'Pass close to potholes and traffic for bonus points'],
  ];
  const showTut = (): void => {
    const [head, text] = TUT[tut.step - 1]!;
    tutEl.querySelector('strong')!.textContent = head;
    tutEl.querySelector('span')!.textContent = text();
    tutEl.hidden = false;
    replay(tutEl, 'is-on');
  };
  const startTutorial = (): void => {
    if (save.tips.includes('tutorial') || save.runs > 0) return;
    tut.step = 1;
    tut.t = 0;
    showTut();
  };
  const endTutorial = (): void => {
    tut.step = 0;
    tutEl.hidden = true;
    world.invuln = 0;
    if (!save.tips.includes('tutorial')) save.tips.push('tutorial');
    store.save(save);
  };
  const tutorialStep = (dt: number, steered: boolean, near: boolean): void => {
    tut.t += dt;
    if (tut.step < 3) world.invuln = Math.max(world.invuln, 0.5);
    const next = (): void => {
      tut.step++;
      tut.t = 0;
      if (tut.step > TUT.length) endTutorial();
      else showTut();
    };
    if (tut.step === 1 && steered && tut.t > 0.6) next();
    else if (tut.step === 2 && ((world.throttle !== 0 && tut.t > 1) || tut.t > 7)) next();
    else if (tut.step === 3 && (near || tut.t > 6)) next();
  };

  /** Plays whatever the campaign is at now. */
  function runNode(): void {
    veil.cover(node()?.place ?? '', () => {
      closeSpot();
      setNode();
    });
  }
  /** What came before this scene was a mission at the same place: the scene is what came of it. */
  function cameOut(list: ReturnType<typeof nodes>): boolean {
    const [was, now] = [list[save.campaign.node - 1], list[save.campaign.node]];
    return (was?.kind === 'foot' || was?.kind === 'place') && was.place === now?.place;
  }
  function setNode(): void {
    const n = node();
    inCampaign = false;
    quest = null;
    // Nothing said in the last place is left on the screen of the next.
    hideComms();
    foot3d.hidePopups();
    save.last = 'story';
    if (!n) {
      // Finished or broken: back to the start.
      save.campaign = newCampaign(save.campaign.endings);
      store.save(save);
      toMenu();
      return;
    }
    if (mode !== 'story') setMode('story');
    // Passed over when the story made it unneeded (Kale sold the fuel or towed the wrecks).
    if (n.skipIf?.some((f) => save.campaign.flags.includes(f))) {
      advance();
      return;
    }
    if (n.chapter) {
      // Chapter select remembers how far each route has been played.
      const key = camp() ?? '';
      if ((save.chapters[key] ?? 0) < n.chapter[0]) save.chapters[key] = n.chapter[0];
    }
    if (n.kind === 'scene') {
      showRoad(nextDrive());
      const scene = (): void => playScene({ ...n.scene, lines: n.scene.lines.filter((l) => !cinePlayerPart.cineSaid.includes(l)) }, n.chapter, n.place, advance);
      // The night over the city before the first scene, the building waking up, and the camp in sight before chapter 6.
      // The story always starts with how it began: "Three Days Before" runs on into the siren night.
      // It used to play once per save, so nobody with an older save ever saw the Gateway and the Taj again.
      if (n.cine === 'opening') playCine('prologue', () => playCine('opening', scene));
      else if (n.cine) playCine(n.cine, scene);
      else if (n.chapter?.[0] === 6) playCine('arrival', scene);
      else {
        cinePlayerPart.cineSaid = [];
        scene();
      }
    } else if (n.kind === 'gate') {
      // The generator runs, the floodlights come on and the gate opens.
      const cp = save.campaign;
      const e = ending(cp.helpers, cp.kindness, camp()!, cp.crew);
      playCine('gates', () => playScene({ bg: cp.helpers >= 2 ? 'dawn' : 'camp', lines: e.gate }, undefined, n.place, advance));
    } else if (n.kind === 'hub') {
      openBoard();
    } else if (n.kind === 'end') {
      const c = camp()!;
      const cp = save.campaign;
      const e = ending(cp.helpers, cp.kindness, c, cp.crew, cp.quests, campTrust(cp.quests, cp.flags).trust);
      const crew = [...cp.crew];
      endingMusic = true;
      playScene({ bg: 'camp', company: 'home', lines: e.lines }, undefined, e.title, () => {
        finishStory(e.title);
        // This was just the beginning: the snow mountains, End of Part 1, the credits, then the
        // family and who made the game.
        playCine('epilogue', () =>
          rollCredits(crew, () => {
            endingMusic = false;
            showFinale(() => show(ui.over));
          }),
        );
      });
    } else {
      showRoad(n.kind === 'drive' ? n : nextDrive());
      routeMapPart.pickCamp = null;
      openRoute();
    }
  }
  const { leaveBoard, openBoard, setBoard } = noticeBoard({
    app,
    get boardStaged() { return boardStaged; },
    set boardStaged(v) { boardStaged = v; },
    camp,
    get mode() { return mode; },
    get setMode() { return setMode; },
    show,
    stage,
    get startQuest() { return startQuest; },
    get state() { return state; },
    set state(v) { state = v; },
    veil,
  });
  /** A side quest: its scene, the job on foot, then (from the results card) its payoff. */
  function startQuest(q: Quest): void {
    sfx.uiSelect?.();
    leaveBoard();
    quest = q;
    playScene({ bg: q.bg, lines: q.intro }, undefined, q.title, () => {
      quest = q;
      if (q.level) runFoot(q.level, q.goal, q.label);
      else runSpot('tower', q.goal, q.label);
    });
  }
  function finishQuest(): void {
    const q = quest;
    quest = null;
    if (!q) return openBoard();
    const cp = save.campaign;
    if (!cp.quests.includes(q.id)) {
      cp.quests.push(q.id);
      save.scrap += q.scrap;
      if (q.id === 'note' || q.id === 'chotu' || q.id === 'medicine') cp.kindness = Math.min(10, cp.kindness + 1);
    }
    store.save(save);
    renderWallet();
    playScene({ bg: q.bg, lines: q.outro }, undefined, q.title, openBoard);
  }
  el('btnNight').addEventListener('click', () => {
    if (!nightReady(save.campaign.quests) || node()?.kind !== 'hub') return;
    sfx.uiSelect?.();
    leaveBoard();
    advance();
  });
  el('btnBoardMenu').addEventListener('click', () => toMenu());

  function advance(): void {
    const done = node();
    // The road picked at the fork lasts for one drive.
    if (done?.kind === 'drive') save.campaign.road = null;
    save.campaign.node++;
    save.campaign.started = true;
    const c = camp();
    // Now and then, something on the road between drives.
    if (done?.kind === 'drive' && !done.alone && c) {
      const drives = roadDrives(nodes());
      const index = drives.indexOf(done);
      const ev = roadEventFor(index, drives.length, save.campaign.flags, save.campaign.endings.length);
      if (ev) {
        save.campaign.flags.push(`ev:${ev.id}`);
        store.save(save);
        showRoad(nextDrive());
        playScene(ev.scene, undefined, done.place.split(' to ').pop() ?? done.place, runNode);
        return;
      }
    }
    store.save(save);
    runNode();
  }
  const finishStory = (title: string): void => {
    const c = camp()!;
    const helpers = save.campaign.helpers;
    const kills = save.campaign.kills;
    const kind = save.campaign.kindness;
    const spare = hoursLeft();
    if (!save.campaign.endings.includes(title)) save.campaign.endings.push(title);
    const noGun = (save.upgrades.gun ?? 0) === 0;
    save.campaign = newCampaign(save.campaign.endings);
    achieve(helpers >= 2 ? 'everyone' : undefined);
    if (noGun) achieve('nogun');
    save.scrap += 100;
    store.save(save);
    state = 'over';
    overReady = true;
    overAction = 'restart';
    ui.overTitle.textContent = 'The End';
    el('overFinalLabel').textContent = CAMPS[c].name;
    ui.overDist.textContent = title.replace('Ending: ', '');
    ['overL1', 'overL2', 'overL3'].forEach((id, i) => (el(id).textContent = ['Road driven', 'Survivors', 'Endings seen'][i]!));
    ui.overScore.textContent = `${routeKm(c)} km`;
    ui.overNear.textContent = String(helpers);
    ui.overCombo.textContent = `${save.campaign.endings.length} of 2`;
    ui.overBadge.hidden = true;
    ui.overEarned.textContent = '+100 scrap for the workshop';
    ui.overBest.textContent = helpers >= 2 ? '' : 'Take more survivors along for the other ending.';
    ui.btnAgain.textContent = 'Play the story again';
    el('overKills').textContent = fmt(kills);
    el('overHours').textContent = `${spare} h`;
    el('overKind').textContent = String(kind);
    for (const x of document.querySelectorAll<HTMLElement>('.stats-extra')) x.hidden = false;
    el('btnCredits').hidden = false;
    show(ui.over);
  };
  const storyStatus = (): string => {
    const cp = save.campaign;
    if (!cp.started) return 'The night of the siren. Get out of Mumbai.';
    const [num, title] = chapterAt(camp(), cp.node);
    return `Continue · Chapter ${num}: ${title}${camp() ? ` · ${kmLeft()} km to go` : ''}`;
  };
  storySub = storyStatus;
  roadKm = () => {
    const c = camp();
    return c ? [Math.round(routeKm(c)) - kmLeft(), Math.round(routeKm(c))] : null;
  };
  renderWallet();
  const renderStoryPick = (): void => {
    const cp = save.campaign;
    const [num, title] = chapterAt(camp(), cp.node);
    el('storyGoCond').textContent = `Chapter ${num} · ${title}`;
    el('storyGoName').textContent = cp.started ? 'Continue the story' : 'Start the story';
    el('storyGoTag').textContent = cp.started
      ? `${node()?.place ?? ''}${camp() ? `. Heading for ${CAMPS[camp()!].name}.` : '.'}`
      : 'Mumbai, 2:47 in the morning. Every phone in the building screams at once.';
    el('storyGoKm').textContent = camp() ? `${kmLeft()} km to go` : cp.endings.length ? `Endings seen: ${cp.endings.length} of 2` : 'Eight chapters, three camps';
    el('storyGoBtn').textContent = cp.started ? 'Continue' : 'Play';
    el('btnStoryNew').hidden = !cp.started;
    const free = save.slots.findIndex((x) => x === null);
    el('storyNewKeep').textContent = free >= 0 ? `Your current story is kept in Slot ${free + 1}` : 'All 3 slots are full: save first to keep it';
    renderChapters();
  };
  const { confirmTap, renderChapters } = chapterSelect({
    get again() { return again; },
    camp,
    get continueSub() { return continueSub; },
    set continueSub(v) { continueSub = v; },
    get map() { return map; },
    node,
    playCine,
    renderStoryPick,
    renderWallet,
    runNode,
    get setMode() { return setMode; },
    show,
    start,
    storyStatus,
    get vehicle() { return vehicle; },
  });
  const saveSlotsPart = saveSlots({
    fmt,
    renderStoryPick,
    renderWallet,
    runNode,
    show,
  });
  const { renderSlots } = saveSlotsPart;
  missionsPage({
    get bar() { return bar; },
    canClaim,
    fmt,
    refreshGoals,
    renderWallet,
    show,
    get state() { return state; },
    today,
  });
  const guidePart = guide({
    deviceNow,
    renderSlots,
    rollCredits,
    saveSlotsPart,
    show,
  });
  const { closeGuide, openControls, openGuide } = guidePart;
  // The card before a walk in the story: read, closed, and off he goes.
  el('btnGuideGo').addEventListener('click', () => closeFootGuide());
  el('btnGuideAll').addEventListener('click', () => openControls(el('footGuide')));
  el('btnGuideOff').addEventListener('click', () => {
    save.settings.footGuide = false;
    store.save(save);
    closeFootGuide();
  });
  support({
    creditsPart,
    endCredits,
    show,
  });
  const { castAhead, openMaps, setMode } = mapPicker({
    get buildDents() { return buildDents; },
    fmt,
    footIn,
    get map() { return map; },
    set map(v) { map = v; },
    get mode() { return mode; },
    set mode(v) { mode = v; },
    noiseEl,
    renderWallet,
    get renderer() { return renderer; },
    get road() { return road; },
    set road(v) { road = v; },
    setFreeRoad,
    show,
    showCityCard,
    showFreeRide,
    get shownCoins() { return shownCoins; },
    set shownCoins(v) { shownCoins = v; },
    get shownMeters() { return shownMeters; },
    set shownMeters(v) { shownMeters = v; },
    get shownScore() { return shownScore; },
    set shownScore(v) { shownScore = v; },
    get sightsOf() { return sightsOf; },
    set sightsOf(v) { sightsOf = v; },
    staBar,
    start,
    get state() { return state; },
    veil,
    world,
  });
  // Buttons.
  ui.btnStart.addEventListener('click', openMaps);
  const again = (): void => {
    if (!overReady) return;
    if (overAction === 'checkpoint' && checkpoint) {
      // Pick up at the checkpoint: the rest of the drive, with the fuel we had there.
      const full = driveMetres(node() as DriveNode);
      driveOffset = checkpoint.at;
      world.configure(world.vehicle, road.laneCount, road.mix, { ...world.rules, goal: full - checkpoint.at, startFuel: checkpoint.fuel });
      start();
      hideComms();
      storyStripPart.beats = storyStripPart.allBeats.filter((b) => b.at * full > checkpoint!.at);
      placeSights(full, checkpoint.at);
      flash('Back at the checkpoint', 1800);
      return;
    }
    if (overAction === 'continue') {
      ui.over.hidden = true;
      softCut(() => {
        if (quest) finishQuest();
        else advance();
      });
    } else if (overAction === 'restart') runNode();
    else {
      const drive = inCampaign && mode === 'story';
      if (drive) {
        // A retry of a drive from the start: the whole drive again, with its lines.
        driveOffset = 0;
        if (checkpoint) checkpoint.passed = false;
        world.configure(world.vehicle, road.laneCount, road.mix, { ...world.rules, goal: driveMetres(node() as DriveNode) });
      }
      start();
      if (drive) {
        hideComms();
        storyStripPart.beats = [...storyStripPart.allBeats];
        placeSights(driveMetres(node() as DriveNode), 0);
      }
    }
  };
  ui.btnAgain.addEventListener('click', again);
  ui.btnResume.addEventListener('click', resume);
  ui.paused.addEventListener('pointerdown', (e) => {
    if (e.target === ui.paused) resume();
  });
  ui.btnPause.addEventListener('click', (e) => {
    e.stopPropagation();
    pause();
  });
  ui.btnMute.addEventListener('click', () => {
    sfx.muted = !sfx.muted;
    save.muted = sfx.muted;
    store.save(save);
    sfx.unlock();
    renderSettings();
  });
  const applyBlood = (): void => {
    foot3d.blood = save.settings.blood;
    renderer.setBlood(save.settings.blood);
  };
  applyBlood();
  ui.btnBlood.addEventListener('click', () => {
    save.settings.blood = !save.settings.blood;
    store.save(save);
    applyBlood();
    renderSettings();
  });
  ui.btnTilt.addEventListener('click', () => {
    const want = !save.settings.tilt;
    // iPhone asks for motion permission, and only from a tap.
    void input.setTilt(want).then((ok) => {
      save.settings.tilt = want && ok;
      ui.tiltNote.hidden = ok || !want;
      ui.tiltNote.textContent = 'Tilt is not available here (no motion sensor, or access was not allowed)';
      store.save(save);
      renderSettings();
    });
  });
  if (save.settings.tilt) void input.setTilt(true);
  const { chooseGfx, setGfx } = settingsPage({
    get applyGlyphs() { return applyGlyphs; },
    applyHaptics,
    applyUltra,
    dynRes,
    foot3d,
    footIn,
    fpsEl,
    haptics,
    input,
    pad,
    pickLevel,
    renderSettings,
    get renderer() { return renderer; },
    resize,
  });
  // Accessibility.
  const setAccess = (change: (st: typeof save.settings) => void): void => {
    change(save.settings);
    store.save(save);
    applyAccess();
    renderSettings();
  };
  for (const [id, v] of [['btnTextM', 'm'], ['btnTextL', 'l'], ['btnTextXL', 'xl']] as const) el(id).addEventListener('click', () => setAccess((st) => (st.textSize = v)));
  el('btnCb').addEventListener('click', () => setAccess((st) => (st.colourBlind = !st.colourBlind)));
  el('btnCaptions').addEventListener('click', () => setAccess((st) => (st.captions = !st.captions)));
  el('btnEasyFont').addEventListener('click', () => setAccess((st) => (st.easyFont = !st.easyFont)));
  el('btnContrast').addEventListener('click', () => setAccess((st) => (st.contrast = !st.contrast)));
  el('btnSpeedo').addEventListener('click', () => setAccess((st) => (st.speedo = !st.speedo)));
  el('btnAssist').addEventListener('click', () => setAccess((st) => (st.assist = !st.assist)));
  el('btnSling').addEventListener('click', () => setAccess((st) => (st.sling = !st.sling)));
  el('btnMouseLook').addEventListener('click', () => setAccess((st) => (st.mouseLook = !st.mouseLook)));
  el('btnCamInvert').addEventListener('click', () => setAccess((st) => (st.camInvert = !st.camInvert)));
  el('btnFootGuide').addEventListener('click', () => setAccess((st) => (st.footGuide = !st.footGuide)));
  const camInput = el<HTMLInputElement>('volCam');
  camInput.addEventListener('input', () => {
    save.settings.camSpeed = Math.max(0.4, Math.min(2, Number(camInput.value) / 100));
    camInput.style.setProperty('--fill', `${Math.round(((save.settings.camSpeed - 0.4) / 1.6) * 100)}%`);
  });
  camInput.addEventListener('change', () => store.save(save));
  // The same choice on the pause card: it takes hold of the picture behind the card at once.
  for (const b of Array.from(el('segPauseGfx').children) as HTMLElement[]) {
    b.addEventListener('click', () => {
      const v = b.dataset.v!;
      if (v === 'auto') el('btnGfxAuto').click();
      else chooseGfx(v === 'ultra' ? 'high' : (v as GraphicsQuality), v === 'ultra');
    });
  }
  el('btnShake').addEventListener('click', () => setAccess((st) => (st.reduceShake = !st.reduceShake)));
  const setView = (change: (st: typeof save.settings) => void): void => {
    change(save.settings);
    store.save(save);
    applyViews();
    renderSettings();
  };
  for (const [id, v] of [['btnViewTop', 'top'], ['btnViewChase', 'chase'], ['btnViewCockpit', 'cockpit']] as const) el(id).addEventListener('click', () => setView((st) => (st.driveView = v)));
  for (const [id, v] of [['btnFootTop', 'top'], ['btnFootThird', 'third']] as const) el(id).addEventListener('click', () => setView((st) => (st.footView = v)));
  /** The camera button, C and the controller's View button: the next view for what Raj is doing now. */
  const cycleView = (): void => {
    // (Up the relay tower the camera goes round with him, and at the lamp it stands behind the lens.)
    if (spot) return;
    setView((st) => {
      if (mode === 'foot') st.footView = nextFootView(st.footView);
      else st.driveView = nextDriveView(st.driveView);
    });
    flash(t(VIEW_NAMES[mode === 'foot' ? save.settings.footView : save.settings.driveView]), 1100);
  };
  el('btnView').addEventListener('click', (e) => {
    e.stopPropagation();
    cycleView();
  });
  el('btnView').addEventListener('pointerdown', (e) => e.stopPropagation());
  window.addEventListener('keydown', (e) => {
    if (state !== 'play' && state !== 'countdown') return;
    if (e.target instanceof HTMLInputElement) return;
    // (On foot V is Little Wolf's.)
    if ((e.code === 'KeyC' || (e.code === 'KeyV' && mode !== 'foot')) && !e.repeat) {
      cycleView();
      e.preventDefault();
    }
  });
  // Third person on foot: Q and E turn the camera; dragging on the right of the screen turns it too.
  const camKeys = new Set<string>();
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyQ' || e.code === 'KeyE') camKeys.add(e.code);
    if (e.code === 'KeyZ' && !e.repeat && mode === 'foot' && state === 'play') foot3d.centreCamera();
  });
  window.addEventListener('keyup', (e) => camKeys.delete(e.code));
  window.addEventListener('blur', () => camKeys.clear());
  let lookId = -1;
  let lookX = 0;
  let lookY = 0;
  /** Turns the on-foot camera by hand: `dx` to the right and `dy` down, radians of a full push. */
  const lookBy = (dx: number, dy: number): void => {
    const k = save.settings.camSpeed;
    if (spot) spot.drag(-dx * k);
    else foot3d.turnCamera(-dx * k, dy * k * (save.settings.camInvert ? -1 : 1));
  };
  /** The mouse has the camera: from the first click until Esc, a menu or the end of the walk. */
  const mouse = new MouseLook(app, {
    turn: (dx, dy) => {
      if (state === 'play' && mode === 'foot') lookBy(dx * 0.0026, dy * 0.0022);
    },
    button: (which, down) => {
      if (which === 1) {
        if (down) foot3d.centreCamera();
      } else footIn.mouse(which, down && state === 'play');
    },
    wheel: (n) => foot3d.zoomCamera(n * 0.35),
    lost: pause,
  });
  const mouseWanted = (): boolean => mode === 'foot' && save.settings.mouseLook && state === 'play' && !foot.escaped && !padUsed;
  // A click on the picture hands the mouse to the camera (the browser asks for a click first).
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.target !== ui.footPad || mouse.on || mouse.refused || !MouseLook.able || !mouseWanted()) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    mouse.take(true);
  }, true);
  ui.footPad.addEventListener('pointerdown', (e) => {
    if (lookId !== -1 || e.target !== ui.footPad) return;
    const r = ui.footPad.getBoundingClientRect();
    if (onStickSide(e.clientX, r.left, r.width, footIn.lefty)) return;
    lookId = e.pointerId;
    lookX = e.clientX;
    lookY = e.clientY;
    ui.footPad.setPointerCapture(e.pointerId);
  });
  ui.footPad.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookId) return;
    foot3d.followAfter = 1.2;
    const k = 0.008 * save.settings.sens;
    lookBy((e.clientX - lookX) * k, (e.clientY - lookY) * k * 0.6);
    lookX = e.clientX;
    lookY = e.clientY;
  });
  const endLook = (e: PointerEvent): void => {
    if (e.pointerId === lookId) lookId = -1;
  };
  ui.footPad.addEventListener('pointerup', endLook);
  ui.footPad.addEventListener('pointercancel', endLook);
  backup({
    chooseGfx,
  });
  const { openWorkshop } = workshop({
    advance,
    get buildDents() { return buildDents; },
    castAhead,
    fmt,
    get garageOpen() { return garageOpen; },
    set garageOpen(v) { garageOpen = v; },
    get inCampaign() { return inCampaign; },
    set inCampaign(v) { inCampaign = v; },
    openRoute,
    renderStoryPick,
    get renderer() { return renderer; },
    get road() { return road; },
    set road(v) { road = v; },
    setMode,
    get shopReturn() { return shopReturn; },
    set shopReturn(v) { shopReturn = v; },
    show,
    start,
    tip,
    world,
  });
  const { bar, closeGarage, step } = garagePage({
    get buildDents() { return buildDents; },
    closeSettings,
    flash,
    fmt,
    freePaint,
    get garageOpen() { return garageOpen; },
    set garageOpen(v) { garageOpen = v; },
    openSettings,
    renderWallet,
    get renderer() { return renderer; },
    setFreeRoad,
    setMode,
    show,
    showFreeRide,
    get vehicle() { return vehicle; },
    set vehicle(v) { vehicle = v; },
    veil,
    world,
  });
  // Esc / Backspace leave Settings too (in fullscreen the first Esc may only exit fullscreen).
  window.addEventListener('keydown', (e) => {
    if (ui.settings.hidden || (e.key !== 'Escape' && e.key !== 'Backspace')) return;
    if (e.target instanceof HTMLInputElement) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    closeSettings();
  });
  const toMenu = (): void => {
    window.clearTimeout(overTimer);
    window.clearTimeout(bannerTimer);
    ui.banner.hidden = true;
    ui.count.hidden = true;
    sfx.unlock();
    world.reset(newSeed());
    renderer.resetRun();
    state = 'menu';
    inCampaign = false;
    leaveBoard();
    closeSpot();
    setMode('free');
    renderWallet();
    show(ui.menu);
  };
  ui.btnQuit.addEventListener('click', toMenu);
  const { closePhoto } = photoMode({
    chapterStart,
    confirmTap,
    flash,
    get inCampaign() { return inCampaign; },
    get mode() { return mode; },
    get overReady() { return overReady; },
    get renderer() { return renderer; },
    runNode,
    show,
    start,
    get state() { return state; },
    toMenu,
  });
  // Pause when the tab is hidden or the window loses focus; resume only on player input.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pause();
      store.save(save);
    }
  });
  window.addEventListener('blur', pause);

  /** Screens that are just buttons: Enter / A chooses what has focus, Esc / B goes back. False when none is open. */
  const onScreen = (a: Action): boolean => {
    const navBack: Array<[HTMLElement, () => void]> = [
      [el('exitAsk'), () => show(ui.menu)],
      [el('support'), () => show(ui.menu)],
      [el('controls'), () => show(guidePart.controlsFrom)],
      [el('footGuide'), closeFootGuide],
      [el('wolfCard'), () => el('btnWolfGo').click()],
      [ui.settings, closeSettings],
      [el('book'), closeBook],
    ];
    for (const [scr, back] of navBack) {
      if (scr.hidden) continue;
      if (a === Action.Pause) {
        sfx.uiBack();
        back();
      } else if (a === Action.Confirm && !navChoose() && scr === el('footGuide')) closeFootGuide();
      return true;
    }
    return false;
  };
  const onAction = (a: Action): void => {
    if (state === 'play') {
      if (a === Action.Pause) pause();
      else if (mode === 'foot') return;
      else if (a === Action.Left) world.steer(-1);
      else if (a === Action.Right) world.steer(1);
      else if (a === Action.Ability || a === Action.Confirm) {
        if (!world.useAbility() && world.alive) replay(abilityBtn, 'is-denied');
      }
    } else if (state === 'countdown') {
      if (a === Action.Pause) pause();
    } else if (state === 'paused') {
      if (renderer.photo) {
        if (a === Action.Pause || a === Action.Confirm) closePhoto();
      } else if (onScreen(a)) return;
      else if (a === Action.Pause) resume();
      else if (a === Action.Confirm && !navChoose()) resume();
    } else if (state === 'menu') {
      if (onScreen(a)) return;
      if (!el('credits').hidden && !el('donate').hidden) {
        if (a === Action.Pause) el('btnDonateClose').click();
        else if (a === Action.Confirm) navChoose();
        return;
      }
      if (!ui.menu.hidden) {
        if (a === Action.Confirm && !navChoose()) navMove(1);
        return;
      }
      // On any other screen, A (Enter) chooses the button the d-pad has focused.
      if (a === Action.Confirm && navRoot() !== ui.garage && navChoose()) return;
      if (!ui.garage.hidden) {
        if (a === Action.Left) step(-1);
        else if (a === Action.Right) step(1);
        else if (a === Action.Confirm) ui.btnVehAction.click();
        else if (a === Action.Pause) closeGarage();
      } else if (!el('workshop').hidden) {
        if (a === Action.Pause) el('btnShopBack').click();
      } else if (!el('slots').hidden) {
        if (a === Action.Pause) el('btnSlotsDone').click();
      } else if (!el('campBoard').hidden) {
        if (a === Action.Pause) toMenu();
      } else if (!el('missions').hidden) {
        if (a === Action.Pause) show(ui.menu);
      } else if (!el('guide').hidden) {
        if (a === Action.Pause) closeGuide();
        else if (a === Action.Left) el('btnGuidePrev').click();
        else if (a === Action.Confirm || a === Action.Right) el('btnGuideNext').click();
      } else if (!el('stats').hidden) {
        if (a === Action.Pause || a === Action.Confirm) show(ui.menu);
      } else if (!el('cine').hidden) {
        if (a === Action.Confirm || a === Action.Pause) endCine();
      } else if (!el('credits').hidden) {
        if (a === Action.Confirm || a === Action.Pause) endCredits();
      } else if (!el('scene').hidden) {
        if (!el('sceneChoices').hidden) {
          // Choices: up and down pick one, A takes it.
          if (a === Action.Confirm && !navChoose()) navMove(1);
          return;
        }
        if (a === Action.Confirm || a === Action.Right) nextLine();
        else if (a === Action.Pause) toMenu();
      } else if (!el('route').hidden) {
        if (a === Action.Confirm) el('btnRouteGo').click();
        else if (a === Action.Pause) toMenu();
      } else if (!ui.storyPick.hidden) {
        if (a === Action.Pause) show(ui.menu);
        else if (a === Action.Confirm) navMove(1);
      } else {
        // Every other screen: B (Esc) presses its Back button; A with nothing focused finds the first button.
        const root = navRoot();
        if (!root) return;
        if (a === Action.Pause) {
          const back = root.querySelector<HTMLElement>('[aria-label="Back"], .back-btn');
          if (back) {
            sfx.uiBack();
            back.click();
          }
        } else if (a === Action.Confirm) navMove(1);
      }
    } else if (state === 'over' && overReady && a === Action.Confirm && !navChoose()) {
      again();
    }
  };

  const footMove = { x: 0, y: 0 };
  /** Right stick, left and right: turns the third-person camera on foot. */
  let padLook = 0;
  let padTilt = 0;
  const gaugeEl = el('climbGauge');
  const gaugeText = el('climbGaugeText');
  const gaugeFill = el('climbGaugeFill');
  let shownGauge = '';
  let spotGoal = '';
  let shownTally = '';
  /** One step of a place with its own rules; when it is over, its cut scene, and then what came of it. */
  const updateSpot = (at: PlacePlay, dt: number): void => {
    const play = state === 'play';
    // (Both are read, so neither waits in the queue for later.)
    const [hit, hop] = [footIn.takeAttack(), footIn.takeDodge()];
    footIn.takeFire();
    footIn.takeReload();
    const look = (camKeys.has('KeyQ') ? 1 : 0) - (camKeys.has('KeyE') ? 1 : 0) - padLook;
    const won = at.update(dt, play ? footIn.moveX : 0, play ? footIn.moveY : 0, play && (hit || hop), play ? look : 0);
    if (play) runStrip(dt);
    const goal = at.goal();
    if (goal !== spotGoal) {
      spotGoal = goal;
      setQuest(goal);
    }
    if (!won) return;
    hideComms();
    setQuest(null);
    gaugeEl.hidden = true;
    endingMusic = true;
    at.scene.playFilm();
    rollFilm(at.scene, () => {
      endingMusic = false;
      // (A job at the camp, or a stop on the road.)
      if (quest) {
        closeSpot();
        finishQuest();
      } else advance();
    });
  };
  /** Its numbers: how far, how many, the two bars, and the one bar under the compass. */
  const drawSpotHud = (at: PlacePlay): void => {
    ui.hudHpFill.style.transform = `scaleX(${(at.hp / 100).toFixed(3)})`;
    ui.hudHp.classList.toggle('is-low', at.hp < 30);
    staFill.style.transform = `scaleX(${at.breath.toFixed(3)})`;
    staBar.classList.toggle('is-low', at.breath < 0.3);
    const [far, count] = at.tally();
    if (ui.dist.textContent !== far) ui.dist.textContent = far;
    if (shownTally !== count) {
      shownTally = count;
      ui.score.textContent = t(count);
    }
    if (shownCoins !== save.scrap) {
      shownCoins = save.scrap;
      ui.hudCoins.textContent = fmt(shownCoins);
    }
    app.classList.toggle('can-act', at.canAct);
    attackWord(at.actWord);
    const g = state === 'play' ? at.gauge() : null;
    const key = g ? `${g.text}|${g.k.toFixed(2)}|${g.tone}` : '';
    if (key === shownGauge) return;
    shownGauge = key;
    gaugeEl.hidden = !g;
    if (!g) return;
    gaugeText.textContent = t(g.text);
    gaugeFill.style.transform = `scaleX(${g.k.toFixed(3)})`;
    gaugeEl.classList.toggle('is-good', g.tone === 'good');
    gaugeEl.classList.toggle('is-bad', g.tone === 'bad');
  };
  /** What the hunt sounds and feels like, and the first-time tips that go with it (systems/hunt.ts). */
  let sneakTipT = 0;
  const huntFeel = (dt: number, play: boolean): void => {
    const e = foot.pack.events;
    const ox = -foot.level.width / 2;
    const at = heard(e.x, e.y, 24);
    huntHud.update(dt, foot);
    if (foot.events.empty) foot3d.popText(t('No stones left'), foot.x, foot.y + 0.8, '#d8d0c0');
    if (e.threw) {
      sfx.hunt('throw');
      haptics.play('toss');
    }
    if (e.stone) {
      if (at) sfx.hunt('stone', at.pan, at.near);
      foot3d.hunt.ring('stone', e.x, e.y, ox);
    }
    if (e.silent) {
      sfx.hunt('silent');
      haptics.play('silent');
      foot3d.popText(t('Unseen!'), foot.events.hitX, foot.events.hitY + 0.6, '#bfe8d0');
    }
    if (e.glance) {
      sfx.hunt('glance', at?.pan ?? 0, at?.near ?? 1);
      haptics.play('glance');
    }
    if (e.rally && at) sfx.hunt('rally', at.pan, at.near);
    if (e.caught && at) sfx.hunt('caught', at.pan, at.near);
    if (e.burst) {
      const g = heard(e.x, e.y, 40);
      sfx.hunt('burst', g?.pan ?? 0, g?.near ?? 0.3);
      haptics.play('burst');
      foot3d.hunt.burst(e.x, e.y, ox);
      foot3d.addShake(16);
    }
    const z = e.who;
    if (z && e.did) {
      const g = heard(z.x, z.y, 26);
      if (e.did === 'crash' && g) {
        sfx.hunt('crash', g.pan, g.near);
        haptics.play('hit');
        foot3d.addShake(9);
      } else if (e.did === 'cry' && g) {
        sfx.hunt('cry', g.pan, g.near);
        foot3d.hunt.ring('cry', z.x, z.y, ox);
        haptics.play('shriek');
      } else if (e.did === 'wind' && z.way === 'bull' && g) {
        sfx.hunt('wind', g.pan, g.near);
        haptics.play('charge');
      } else if ((e.did === 'listen' || e.did === 'flail') && g) sfx.hunt(e.did, g.pan, g.near);
    }
    // The first time one of them stands about near him and has not seen him: how to go about it.
    if (!play || save.tips.includes('sneak') || foot.t < 4 || storyStripPart.tipSoon) return;
    sneakTipT -= dt;
    if (sneakTipT > 0) return;
    sneakTipT = 0.5;
    if (foot.zombies.some((q) => q.active && q.down === 0 && !q.asleep && !q.by && foot.pack.unaware(q) && Math.hypot(q.x - foot.x, q.y - foot.y) < 9)) tip('sneak');
  };
  const aimDot = el('aimDot');
  const dogBtn = el('btnDog');
  const dogWord = el('dogWord');
  const dogRing = dogBtn.querySelector<HTMLElement>('.dog-ring')!;
  const DOG_WORDS: Record<DogJob | 'none', string> = { light: 'Wolf', attack: 'Attack', fetch: 'Fetch', show: 'Show', lead: 'Lead', stay: 'Stay', none: 'Sheru' };
  let dogT = 0;
  const dogHelpPart = dogHelp({
    DOG_WORDS,
    deviceNow,
    dogBtn,
    dogRing,
    get dogT() { return dogT; },
    set dogT(v) { dogT = v; },
    dogWord,
    feelPiece,
    foot,
    foot3d,
    footIn,
    get glyphFamily() { return glyphFamily; },
    haptics,
    get inCampaign() { return inCampaign; },
    mouse,
    get padUsed() { return padUsed; },
    playCine,
    show,
    get state() { return state; },
    set state(v) { state = v; },
    tip,
    tipEl,
    get tipSoon() { return storyStripPart.tipSoon; },
  });
  const { askDog, drawDogButton, wolfHow, wolfStep } = dogHelpPart;
  const updateFoot = (dt: number): void => {
    if (spot) return updateSpot(spot, dt);
    const play = state === 'play';
    if (play) {
      const turn = (camKeys.has('KeyE') ? 1 : 0) - (camKeys.has('KeyQ') ? 1 : 0);
      if (turn) lookBy(turn * dt * 2.2, 0);
      if (padLook || padTilt) lookBy(padLook * dt * 3, -padTilt * dt * 1.7);
      // Whoever steers the camera himself wants it left where he put it.
      if (mouse.on) foot3d.followAfter = Infinity;
      else if (padLook || padTilt) foot3d.followAfter = 2.6;
      else if (turn) foot3d.followAfter = 1.2;
      foot.aim = foot3d.aim;
    }
    foot3d.moveFor(play ? footIn.moveX : 0, play ? footIn.moveY : 0, footMove);
    foot.pack.low = play && footIn.low && !foot.leave;
    if (footIn.takeThrow() && play) foot.throwStone();
    const order = footIn.takeDog();
    if (order && play) askDog(order);
    drawDogButton(dt);
    dt *= wolfStep(dt, play);
    if (state !== 'play' && play) return;
    aimDot.hidden = !(play && foot.aim !== null && foot.hasPistol && foot.alive && !foot.escaped);
    foot.update(dt, footMove.x, footMove.y, play && footIn.takeAttack(), play && footIn.takeDodge(), play && footIn.takeFire(), play && footIn.takeReload());
    // (He is up again to jump clear of one that was on him.)
    if (play && !foot.pack.low) footIn.low = false;
    updateTasks(dt);
    huntFeel(dt, play);
    const ev = foot.events;
    if (ev.shot) {
      sfx.pistol();
      foot3d.muzzle(ev.shotX, ev.shotY, ev.shotHit);
      foot3d.addShake(3);
      foot3d.startleSheru();
      haptics.play('shot');
    }
    if (ev.reload) {
      sfx.reload();
      haptics.play('reload');
    }
    if (ev.dry) {
      haptics.play('dry');
      sfx.dryFire();
      foot3d.popText(t('Out of rounds'), foot.x, foot.y + 0.8, '#ff9a7a');
    }
    if (ev.swing || ev.dodge) {
      sfx.swish();
      haptics.play(ev.dodge ? 'dodge' : 'swing');
    }
    if (ev.shriek) {
      haptics.play('shriek');
      sfx.shriek(Math.max(-1, Math.min(1, (ev.shriekX - foot.x) / 8)));
      foot3d.popText('!', ev.shriekX, ev.shriekY, '#ff5a3a');
    }
    if (play && foot.moving) {
      // (Softly, or with his arms full, the steps come further apart.)
      const pace = Math.min(1, Math.hypot(footMove.x, footMove.y)) * foot.tasks.pace;
      stepT -= dt * (0.45 + 0.55 * pace);
      if (stepT <= 0) {
        stepT = STEP_EVERY;
        sfx.step(surfaceFor(footLevel.layout), pace < SOFT && foot.tasks.held < 0);
      }
    } else stepT = 0;
    // Every zombie in earshot has its own voice, on its own clock, from where it stands: a rasping
    // breath while it wanders, a moan once it hunts Raj, a snarl as it lunges. At most a few speak
    // at once, nearest first, so a crowd is a texture rather than a wall of noise.
    groanT -= dt;
    let voices = groanT > 0 ? 0 : 2;
    if (groanT <= 0) groanT = 0.35;
    foot.zombies.forEach((z, i) => {
      const lunging = z.active && z.down === 0 && z.lunge > 0;
      if (!play || !z.active || z.down > 0 || z.hp < 0) {
        zLunging[i] = false;
        return;
      }
      const g = heard(z.x, z.y, 12);
      if (lunging && !zLunging[i] && g) sfx.zombie('attack', g.pan, g.near, z.variant * 0.37);
      zLunging[i] = lunging;
      zVoiceT[i] = (zVoiceT[i] ?? 1 + (i % 5) * 0.7) - dt;
      if (zVoiceT[i]! > 0 || !g || voices <= 0) return;
      voices--;
      const hunting = z.hunt > 0 || z.seen;
      sfx.zombie(hunting ? 'groan' : 'idle', g.pan, g.near, z.variant * 0.37 + Math.random() * 0.2);
      zVoiceT[i] = (hunting ? 2.2 : 3.5) + Math.random() * 2.5;
    });
    // Something far off, now and then, while nobody is after him and nobody is talking.
    farT -= dt;
    if (farT <= 0) {
      farT = farEvery(foot.tasks.dark || foot.tasks.sunrise > 0, Math.random());
      const light = foot.tasks.sunrise;
      const all = farSounds(foot.level, light);
      // The birds at the end of the last night are not waiting for quiet.
      const calm = light > BIRDS_WAKE || play && commsEl.hidden && foot.tasks.lure.t <= 0 && !foot.zombies.some((z) => z.active && z.down === 0 && z.hunt > 0);
      if (!calm || !all.length) farT = Math.min(farT, 5);
      else sfx.far(all[Math.floor(Math.random() * all.length)]!, (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.5));
    }
    if (ev.hits > 0) {
      foot3d.hitFx(ev.hitX, ev.hitY, ev.kills > 0);
      if (!ev.shot && ev.hits > ev.dogHits) sfx.hit(foot.weapon);
      const hv = heard(ev.hitX, ev.hitY, 14);
      if (hv) sfx.zombie(ev.kills > 0 ? 'death' : 'hit', hv.pan, hv.near);
      foot3d.addShake(4);
      if (!ev.shot) haptics.play(ev.counter || ev.combo || ev.kills > 0 ? 'heavy' : 'strike');
    }
    foot3d.jobs.wolf.feed(ev.hits - ev.dogHits, ev.kills - ev.dogKills, ev.counter);
    if (ev.kills > 0) foot3d.popText(`+${ev.kills * 5}`, ev.hitX, ev.hitY, '#c9e08a');
    if (ev.counter) {
      foot3d.popText(t('Counter!'), ev.hitX, ev.hitY + 0.6, '#ffd23a');
      foot3d.addShake(5);
    } else if (ev.combo) foot3d.popText(t('Heavy cut!'), ev.hitX, ev.hitY + 0.6, '#ffb070');
    if (ev.tired && performance.now() > tiredAt) {
      tiredAt = performance.now() + 2500;
      foot3d.popText(t('Out of breath'), foot.x, foot.y + 0.8, '#9ab0c8');
    }
    if (ev.hurt) {
      const hd = el('hurtDir');
      hd.style.setProperty('--a', `${foot3d ? foot3d.compassDeg(Math.cos(foot.hurtFrom), Math.sin(foot.hurtFrom)) : 90 - (foot.hurtFrom * 180) / Math.PI}deg`);
      replay(hd, 'is-on');
      sfx.thud();
      foot3d.hurt();
      replay(ui.flash, 'is-on');
      haptics.play('hurt');
    }
    if (ev.loot) {
      haptics.play(ev.loot === 'scrap' ? 'found' : 'prize');
      const name = foot.level.supplyNames?.[ev.loot] ?? {
        scrap: `+${ev.lootAmount} scrap`, fuel: 'Fuel can!', med: 'Medkit +35', inhaler: "Lara's inhaler!",
        keys: "Colonel's keys!", tools: "Tanvi's toolbox!", part: 'Generator part!', jack: 'Car jack!',
        phone: 'Your phone', torch: 'Torch!', clue: foot.level.clue?.name ?? 'Something useful',
        pistol: foot.level.pistol?.name ?? 'A pistol', ammo: `+${ev.lootAmount} rounds`,
      }[ev.loot] ?? '';
      if (ev.loot === 'pistol' && inCampaign) {
        const fl = save.campaign.flags;
        if (!fl.includes('pistol')) fl.push('pistol');
        save.campaign.mag = foot.mag;
        save.campaign.ammo = foot.ammo;
        store.save(save);
        flash(`A pistol and eight rounds. ${byHand(GLYPHS[glyphFamily()].rt, 'Press Fire', 'Press F')} to shoot. Gunshots draw the infected.`, 3600);
      }
      if (ev.loot === 'scrap') sfx.coin(2);
      else sfx.fuel();
      foot3d.popText(name, ev.lootX, ev.lootY, ev.loot === 'scrap' ? '#d4d8dc' : '#ffc21a');
      // A clue to the cargo ship: remembered for the story, and worth a moment on screen.
      if (ev.loot === 'clue' && foot.level.clue && inCampaign) {
        const fl = save.campaign.flags;
        if (!fl.includes(foot.level.clue.flag)) fl.push(foot.level.clue.flag);
        store.save(save);
        flash(`${t('Found a clue:')} ${foot.level.clue.name}`, 2600);
      }
      if (ev.loot !== 'scrap' && ev.loot !== 'med' && ev.loot !== 'clue' && ev.loot !== 'pistol' && ev.loot !== 'ammo' && foot.exitOpen && !foot.tasks.on) {
        flash(quest ? quest.doneFlash : { apartment: 'A car alarm! Get to the SUV', pump: 'Enough fuel! Back to the SUV', mall: 'Got it! Back to the door', gates: 'All three! Run to the generator', roadblock: 'Road clear! Back to the SUV', flat: 'Someone is at the door…', stairwell: 'Down to the lobby', camp: 'Got it! Back to the gate', temple: 'That is everything. Back to the SUV', falls: 'That is everything. Back to the SUV', shore: 'That is everything. Back to the SUV' }[foot.level.layout as string] ?? 'That is everything. Back to the SUV', 1900);
      }
    }
    // Down: the card at once. Out: Raj walks on to the car or through the door first, and only then.
    if (foot.escaped && state === 'play') {
      if (ev.done) {
        leftFor = 0;
        // Somebody he saved here is remembered.
        const saved = foot.level.saves;
        if (saved && inCampaign && !save.campaign.flags.includes(saved)) {
          save.campaign.flags.push(saved);
          store.save(save);
        }
        app.classList.add('is-leaving');
        ui.footPad.hidden = true;
        sfx.ding(2);
      }
      leftFor += dt;
      if (foot.gone) waitFor += dt;
      else waitFor = 0;
      // The others get a moment to climb in too; a tap or a swing skips the rest.
      const skip = leftFor > 0.6 && (footIn.takeAttack() || footIn.takeDodge());
      if (skip || (foot.gone && (foot3d.allOut || waitFor > 2.5)) || leftFor > 9) {
        app.classList.remove('is-leaving');
        gameOver();
      }
    } else if (ev.done && state === 'play') gameOver();
    foot.clearEvents();
  };

  /** Seconds since Raj reached the way out, and since he was in the car or through the door. */
  let leftFor = 0;
  let waitFor = 0;
  let tiredAt = 0;
  const laneCenterX = (): number => (world.lanePos + 0.5) * world.roadWidth / world.laneCount;
  // Game controller: the stick or d-pad steers, triggers drive and brake (as far as they are
  // pressed), A/X swing or use the ability, B dodges, Start pauses. Every menu, scene, map and
  // cinematic takes the d-pad or stick to move, A to choose and B to go back.
  let padStick = 0;
  let padSide = 0;
  let padRepeat = 0;
  const padInputPart = padInput({
    cycleView,
    drawFootGuide,
    flash,
    foot,
    foot3d,
    footIn,
    haptics,
    input,
    get mode() { return mode; },
    mouse,
    navGo,
    navMove,
    navRoot,
    pad,
    get padFam() { return padFam; },
    set padFam(v) { padFam = v; },
    get padLook() { return padLook; },
    set padLook(v) { padLook = v; },
    get padOn() { return padOn; },
    set padOn(v) { padOn = v; },
    get padRepeat() { return padRepeat; },
    set padRepeat(v) { padRepeat = v; },
    get padSide() { return padSide; },
    set padSide(v) { padSide = v; },
    get padStick() { return padStick; },
    set padStick(v) { padStick = v; },
    get padTilt() { return padTilt; },
    set padTilt(v) { padTilt = v; },
    get padUsed() { return padUsed; },
    set padUsed(v) { padUsed = v; },
    pause,
    renderSettings,
    get renderer() { return renderer; },
    showTut,
    get spot() { return spot; },
    get state() { return state; },
    toggleBook,
    tut,
    wolfHow,
  });
  const { applyGlyphs, glyphFamily, readPad } = padInputPart;
  /** What the cockpit's dials and phone say: the next stop on the route and how the ride is doing. */
  const updateDash = (dt: number): void => {
    const view = renderer.inCockpit ? 'cockpit' : '';
    if (document.body.dataset.view !== view) document.body.dataset.view = view;
    const dash = renderer.dash;
    if (!dash || !renderer.inCockpit) return;
    dash.speed = Math.max(0, world.speed * 3.6);
    padInputPart.dashIn -= dt;
    if (padInputPart.dashIn > 0) return;
    padInputPart.dashIn = 0.2;
    dash.topSpeed = 100;
    dash.body = world.dents;
    dash.bodyMax = world.vehicle.dents;
    const n = inCampaign ? node() : undefined;
    if (n?.kind === 'drive') {
      const full = driveMetres(n);
      const at = Math.min(full, world.dist + driveOffset);
      const [from, to] = (n.place.includes(' to ') ? n.place.split(' to ') : ['Start', n.place]).map((w) => w[0]!.toUpperCase() + w.slice(1)) as [string, string];
      const km = (m: number): string => {
        const k = (Math.max(0, m) / full) * n.km;
        return k < 10 ? `${k.toFixed(1)} km` : `${Math.round(k)} km`;
      };
      const half = checkpoint && !checkpoint.passed && at < checkpoint.at;
      Object.assign(dash, {
        fuel: world.fuel, from, to, progress: at / full, mark: checkpoint ? checkpoint.at / full : null,
        nextKind: half ? 'Next checkpoint' : 'Next stop',
        next: half ? `Halfway to ${to}` : to,
        nextDistance: km((half ? checkpoint!.at : full) - at),
        clock: `${hoursLeft()} h left`, network: 'No service', radio: beaconOn ? 'CAMP BEACON' : 'NO SIGNAL',
        odometer: 48210 + kmDone(camp()!, save.campaign.node) + (at / full) * n.km,
      });
      return;
    }
    // Free Run: a fare to drop off, the best run to beat, or simply the next kilometre.
    const d = world.dist;
    const best = save.bestDistance;
    const fare = world.fare;
    const goal = fare ? fare.dropY : d < best - 5 ? best : (Math.floor(d / 1000) + 1) * 1000;
    const start = fare ? Math.min(d, goal - 300) : d < best - 5 ? 0 : goal - 1000;
    const name = fare ? 'Drop-off' : d < best - 5 ? 'Your best run' : `${goal / 1000} km`;
    const now = new Date();
    // The phone keeps the player's own time, but never two in the afternoon under street lamps.
    const h = now.getHours();
    if (renderer.nightDrive !== (h < 6 || h >= 19)) now.setHours((h + 12) % 24);
    Object.assign(dash, {
      fuel: null, from: 'Start', to: name, progress: (d - start) / Math.max(1, goal - start), mark: null,
      nextKind: fare ? 'Passenger aboard' : d < best - 5 ? 'Next to beat' : 'Next checkpoint',
      next: name, nextDistance: formatDistance(Math.max(0, goal - d)),
      clock: now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }), network: '4G', radio: 'FM 98.3',
      odometer: 12640 + d / 1000,
    });
  };
  const speedEl = el('hudSpeed');
  const speedNum = el('hudSpeedNum');
  const compass = new CompassBar(el('footCompass'));
  const marks: Mark[] = [];
  /** Speedometer and the on-foot compass, once a frame. */
  const drawHudExtras = (): void => {
    const playing = state === 'play' || state === 'paused';
    const showSpeed = playing && mode !== 'foot' && save.settings.speedo;
    speedEl.hidden = !showSpeed;
    if (showSpeed) speedNum.textContent = String(Math.round(world.speed * 3.6));
    const bearings = playing && mode === 'foot' && (spot !== null || (!foot.escaped && foot3d !== null));
    if (bearings !== app.classList.contains('has-compass')) app.classList.toggle('has-compass', bearings);
    if (!bearings || spot) huntHud.hide();
    if (bearings && spot) {
      marks.length = 0;
      if (save.settings.guide) spot.marks(marks);
      compass.draw(spot.scene.heading, marks);
    } else if (bearings) {
      footMarks(foot, marks);
      if (!save.settings.guide) marks.length = 0;
      compass.draw(foot3d.heading, marks);
      const to = marks[0]?.kind === 'goal' || marks[0]?.kind === 'exit' ? marks[0] : null;
      foot3d.pointTo(to);
    } else compass.hide();
  };
  const update = (dt: number): void => {
    // Taps made while a place loads are not meant for what comes up.
    if (veil.on) {
      input.drain(() => undefined);
      return;
    }
    // Leaving a run mid-tutorial (to the menu, a map or the story) ends it.
    if (tut.step > 0 && (state === 'menu' || mode !== 'free')) endTutorial();
    readPad();
    if (mouse.on && !mouseWanted() && state !== 'countdown') mouse.give();
    input.drain(onAction);
    if (state === 'play') save.totals.time += dt;
    world.throttle = state === 'play' ? input.throttle : 0;
    if (state === 'countdown') {
      countT += dt;
      const beat = Math.min(3, Math.floor(countT / BEAT));
      if (beat !== countBeat) {
        countBeat = beat;
        showBeat(beat);
      }
      if (beat >= 3) {
        state = 'play';
        show(null);
        window.setTimeout(() => {
          if (state !== 'countdown') ui.count.hidden = true;
        }, 450);
      }
      world.attract(dt, 0);
    } else if (mode === 'foot' && (state === 'play' || state === 'over')) {
      updateFoot(dt);
    } else if (state === 'play' || state === 'over') {
      if (state === 'play' && world.alive) {
        // The road through the controller: the brakes under one trigger, the engine under the other,
        // and the dead dragging at the doors.
        const pace = Math.min(1, world.speed / 25);
        const drag = Math.min(2, world.clingers) * (0.1 + 0.08 * Math.sin(performance.now() / 90));
        haptics.hum(drag, drag * 0.5, world.throttle < 0 ? -world.throttle * pace * 0.35 : 0, world.throttle > 0 ? world.throttle * 0.14 : 0);
      }
      const slowmo = !world.alive && world.endReason === 'wreck' && world.crashT < SLOWMO_TIME;
      world.update(slowmo ? dt * SLOWMO_SCALE : dt);
      const ev = world.events;
      if (mode === 'story' && state === 'play' && world.alive) {
        updateBeats(dt, (world.rules.goal ?? 0) + driveOffset);
        if (inCampaign && checkpoint && !checkpoint.passed && world.dist + driveOffset >= checkpoint.at) {
          checkpoint.passed = true;
          checkpoint.fuel = Math.max(0.35, world.fuel);
          flash('Checkpoint', 1600);
          sfx.ding(2);
        }
      }
      else if (!commsEl.hidden && state !== 'play') hideComms();
      if (deadRoad() && state === 'play') {
        groanT -= dt;
        if (groanT <= 0) {
          groanT = 1.8 + Math.random() * 2.5;
          let best: { pan: number; near: number } | null = null;
          const cx = laneCenterX();
          for (const o of world.obstacles) {
            if (!o.active || o.down > 0 || !ZOMBIE_KINDS.has(o.kind) || o.y < world.dist) continue;
            const g = groanAt(o.x - cx, o.y - world.dist, 45);
            if (g && (!best || g.near > best.near)) best = g;
          }
          if (best) sfx.groan(best.pan, best.near * 0.8);
        }
      }
      if (ev.laneChange !== 0) {
        haptics.play('lane');
        sfx.swish();
        if (squeals(world.speed, B.maxSpeed) && performance.now() > squealAt) {
          squealAt = performance.now() + 900;
          sfx.squeal();
        }
      }
      if (ev.nearMiss > 0) {
        sfx.ding(ev.nearMiss);
        haptics.play('nearMiss', 0.7 + Math.min(3, ev.nearMiss) * 0.1);
        // A close pass by a cow gets a moo (not every time).
        if (performance.now() > mooAt && world.obstacles.some((o) => o.active && o.kind === ObstacleKind.Cow && Math.abs(o.y - ev.nearMissY) < 1.5)) {
          mooAt = performance.now() + 4000;
          sfx.moo();
        }
        const label = ev.nearMiss > 1 ? `Close one! ×${ev.nearMiss}` : 'Close one!';
        renderer.popText(label, ev.nearMissX, ev.nearMissY + 1.5, '#ffc21a', 22);
        renderer.popText(`+${ev.nearMissPoints}`, ev.nearMissX, ev.nearMissY, '#f7f2e7', 18);
      }
      if (ev.milestone > 0) milestone(ev.milestone);
      if (ev.district && mode === 'free' && state === 'play') flash(ev.district, 1800);
      if (ev.letter) {
        const h = hunt();
        save.hunt.found = Math.min(h.word.length, h.found + 1);
        sfx.ding(4);
        renderer.popText(ev.letter, laneCenterX(), world.dist + 2, '#ffc21a', 34);
        if (save.hunt.found >= h.word.length) {
          save.coins += HUNT_PRIZE;
          flash(`${t('Word hunt complete')}: ${h.word}! +${HUNT_PRIZE}`, 2600);
        } else flash(`${t('Word hunt')}: ${huntShown()}`, 2000);
        store.save(save);
      }
      if (ev.farePicked) {
        sfx.ding(3);
        renderer.popText(t('Fare on board!'), laneCenterX(), world.dist + 2, '#3ad17a', 22);
      }
      if (ev.farePaid > 0) {
        sfx.coin(6);
        sfx.horn();
        renderer.popText(`+${ev.farePaid} ${t('fare')}`, laneCenterX(), world.dist + 2, '#3ad17a', 24);
        haptics.play('prize');
      }
      if (ev.fareLost) {
        sfx.thud();
        renderer.popText(t('The fare got out'), laneCenterX(), world.dist + 2, '#ff7a63', 20);
      }
      if (ev.ability) {
        const k = ev.ability;
        if (k === 'horn') sfx.hornBlast(world.vehicle.id === 'van');
        else if (k === 'shove') sfx.whack();
        else sfx.swish();
        renderer.ability(k);
        renderer.popText(t(ABILITY_UI[k].pop), laneCenterX(), world.dist + 2, ABILITY_UI[k].tint, 22);
        haptics.play('ability');
      }
      if (ev.abilityReady) {
        sfx.ready();
        haptics.play('ready');
        abilityBtn.classList.remove('is-denied');
      }
      if (ev.scrape) {
        sfx.scrape();
        renderer.burst(ev.hitX, ev.hitY);
        renderer.jolt('hit', -ev.hitFrom * 0.5);
        renderer.addShake(5);
        renderer.popText(t('Squeezed through!'), ev.hitX, ev.hitY + 1.5, ABILITY_UI.jugaad.tint, 20);
        haptics.play('scrape');
      }
      if (ev.shoved > 0 || ev.ploughed > 0) {
        sfx.whack();
        haptics.play('ram');
        renderer.addShake(6);
        if (ev.shoved > 0) renderer.popText(t('Shoved!'), laneCenterX(), world.dist + 3, ABILITY_UI.shove.tint, 20);
      }
      if (tut.step > 0) {
        if (mode === 'free' && state === 'play' && world.alive) tutorialStep(dt, ev.laneChange !== 0, ev.nearMiss > 0);
        else endTutorial();
      }
      if (ev.cityEvent) {
        flash(ev.cityEvent, 2600);
        sfx.horn();
      }
      if (ev.coins > 0) {
        coinStreak = coinStreakT > 0 ? coinStreak + ev.coins : 0;
        coinStreakT = 0.6;
        sfx.coin(coinStreak);
        haptics.play('coin');
        replay(ui.hudCoins.parentElement!, 'pop');
      }
      coinStreakT -= dt;
      if (mode === 'story' && inCampaign) {
        if (ev.clung) {
          sfx.thud();
          haptics.play('grabbed');
          renderer.addShake(4);
          bark('tanvi', world.clingers > 1 ? 'Another one on the doors! Hug the rail, scrape them off!' : 'One is hanging on my door! Get close to the rail or a wreck!');
        }
        if (ev.unclung > 0) renderer.popText('Scraped off!', laneCenterX(), world.dist + 2, '#ffc21a', 18);
        if (ev.partBroken) {
          haptics.play('broken');
          const line: Record<Part, string> = {
            tyre: 'That was the front tyre. She will pull on every turn now.',
            lights: 'A headlight is smashed. Watch the road, Raj.',
            radiator: 'The radiator is leaking. We will burn fuel faster.',
          };
          bark('tanvi', line[ev.partBroken]);
          flash(`${PART_NAMES[ev.partBroken]} broken`, 1800);
        }
        if (world.noise > 0.75 && !storyStripPart.noiseWarned) {
          storyStripPart.noiseWarned = true;
          if (!(inCampaign && (node() as DriveNode).alone)) bark('lara', 'Papa, the noise! More of them are coming out!');
        } else if (world.noise < 0.3) storyStripPart.noiseWarned = false;
      }
      if (ev.rams > 0) {
        sfx.whack();
        renderer.burst(ev.ramX, ev.ramY);
        renderer.addShake(ev.rams > 1 ? 9 : 5);
        renderer.jolt('ram', ev.ramOff, ev.rams);
        renderer.popText(`+${ev.rams * 5}`, ev.ramX, ev.ramY + 1, '#c9e08a', 18);
        haptics.play('ram', ev.rams > 1 ? 1 : 0.8);
      }
      if (ev.shot) {
        sfx.shot();
        haptics.play('gun');
        renderer.shot(ev.shotX, ev.shotY);
      }
      if (ev.power) {
        const k = ev.power;
        sfx.ding(k === 'chest' ? 5 : 4);
        haptics.play('prize');
        flash(POWER_NAMES[k], 1300);
        renderer.popText(k === 'chest' ? `+${CHEST_COINS}` : POWER_NAMES[k], laneCenterX(), world.dist + 1.5, POWER_COLOURS[k], 22);
      }
      if (ev.shieldPop) {
        sfx.thud();
        renderer.popText('Shield!', laneCenterX(), world.dist + 1.5, POWER_COLOURS.shield, 22);
        haptics.play('shield');
      }
      if (ev.fuel) {
        sfx.fuel();
        haptics.play('prize');
        renderer.popText(`Fuel +${Math.round(40 / world.rules.tank)}%`, laneCenterX(), world.dist + 2, '#ffc21a', 20);
      }
      if (ev.bump) {
        sfx.bump();
        renderer.jolt('bump');
        renderer.addShake(7);
        haptics.play('bump');
      }
      if (ev.hit) {
        renderer.burst(ev.hitX, ev.hitY);
        renderer.addShake(ev.crash ? 18 : 10);
        replay(ui.flash, 'is-on');
        if (ev.crash) {
          sfx.crash();
          renderer.crash(world.targetLane >= 1 ? 1 : -1);
        } else {
          sfx.thud();
          // Shoved away from whatever hit it.
          renderer.jolt('hit', -ev.hitFrom);
          renderer.popText(deadRoad() ? '−1 armour' : '−1 dent', ev.hitX, ev.hitY + 1, '#ff7a63', 20);
        }
        haptics.play(ev.crash ? 'crash' : 'hit');
      }
      if ((ev.crash || ev.arrived) && state === 'play') {
        if (ev.arrived) {
          sfx.horn();
          flash('Made it!', 1400);
        }
        gameOver();
      }
      world.clearEvents();
    } else if (state === 'menu') {
      world.attract(dt);
    } else {
      world.prevDist = world.dist;
      world.prevLanePos = world.lanePos;
    }
  };

  // Dev-only handle for play-testing set pieces from the browser console.
  if (import.meta.env.DEV) (window as unknown as { pd: unknown }).pd = { towerKit: { TowerScene, Climb }, lampKit: { LampScene, Beam }, ropeKit: { RopeScene, Ride }, get spot() { return spot; }, runSpot: (id: PlaceId) => runSpot(id, 'Look around', 'Found'), get film() { return film; }, renderer, sfx, ambience, foot3d, get gl() { return renderer.webgl; }, foot, stage: (k: import('./data/beats').SetPiece) => renderer.stage(k), world, menuBg, cineObj: cine, stageObj: stage, save, nodes: campaignNodes, quests: questsFor, taskProp, cine: (k: CineKind | 'dam') => playCine(k, () => show(ui.menu)), credits: () => rollCredits(['Meera', 'Imran'], () => show(ui.menu)), finale: () => showFinale(() => show(ui.menu)), story: (i: number) => { save.campaign.node = i; runNode(); }, runFoot: (lv: FootLevel) => runFoot(lv, "Explore"), storyStage: stage };
  const lightningEl = el('lightning');
  /** Smoothed danger (0..1) that drives the Story music. */
  let threat = 0;
  const heart = new Heart();
  const calmMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const dreadEl = el('dread');
  const threatNow = (): number => {
    if (state !== 'play') return 0.1;
    if (spot) return spot.threat;
    let t = 0;
    if (mode === 'foot') {
      for (const z of foot.zombies) {
        if (!z.active || z.down > 0) continue;
        const d = Math.hypot(z.x - foot.x, z.y - foot.y);
        if (d < 9) t += ((9 - d) / 9) * 0.5;
      }
      if (foot.hp < 35) t += 0.3;
    } else {
      for (const o of world.obstacles) {
        if (!o.active || o.down > 0 || !ZOMBIE_KINDS.has(o.kind)) continue;
        const ahead = o.y - world.dist;
        if (ahead > -2 && ahead < 70) t += o.kind === ObstacleKind.Horde ? 0.35 : 0.16;
      }
      if (world.dents <= 1) t += 0.3;
      if (world.fuel < 0.15) t += 0.15;
    }
    return Math.min(1, t);
  };
  /** Menu screens drawn over the lookout above the city rather than the live road. */
  const menuBgScreens = [ui.menu, ui.settings, el('controls'), el('exitAsk'), el('support'), el('slots'), el('missions'), el('stats'), el('guide'), ui.storyPick];
  const menuBgOn = (): boolean => state === 'menu' && menuBgScreens.some((x) => !x.hidden);
  let menuBgW = 0;
  let menuBgH = 0;
  const drawMenuBg = (frameDt: number): void => {
    if (!menuBg.active) {
      // Back from a drive or a scene: the lookout is built again behind the card.
      if (!veil.on && booted) {
        veil.cover('', () => undefined);
        return;
      }
      menuBg.start('menu', { crew: 0, campName: '', everyone: false, paint: paintColour(save.paint) });
      menuBgW = 0;
    }
    if (app.clientWidth !== menuBgW || app.clientHeight !== menuBgH) {
      menuBgW = app.clientWidth;
      menuBgH = app.clientHeight;
      menuBg.resize(menuBgW, menuBgH);
    }
    menuBg.draw(Math.min(frameDt, 0.05));
  };
  // The browser can take the graphics chip away (a phone short of memory, a driver restart). three.js
  // sets itself up again when it comes back; until then the game waits instead of running blind.
  let lostPicture = false;
  const view = renderer.webgl.domElement;
  view.addEventListener('webglcontextlost', () => {
    lostPicture = true;
    if (state === 'play' || state === 'countdown') pause();
    flash(t('Getting the picture back…'), 8000);
  });
  view.addEventListener('webglcontextrestored', () => {
    lostPicture = false;
    ui.banner.hidden = true;
    renderer.warm();
  });
  /** The loading card at the very start has gone. */
  let booted = false;
  // The screen stays on through play, scenes and cut scenes, and may sleep on menus and when paused.
  const awake = new Awake(navigator as ConstructorParameters<typeof Awake>[0], () => !document.hidden);
  window.setInterval(() => awake.keep(state === 'play' || state === 'countdown' || !el('scene').hidden || !el('cine').hidden || !el('credits').hidden), 2000);
  // Two fingers on an iPhone would zoom the page, and a long press would open a menu, in the middle of a fight.
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  app.addEventListener('contextmenu', (e) => {
    if (!(e.target as HTMLElement).closest('a, input')) e.preventDefault();
  });
  const render = (alpha: number, frameDt: number): void => {
    haptics.step(performance.now());
    // Behind the dark card: nothing to draw until the new place is made, and no time passes in it
    // until its shaders are ready and it has been on screen.
    if (veil.waiting || lostPicture) {
      music.update();
      return;
    }
    renderNow(alpha, shadersPending() ? 0 : frameDt);
    if (veil.on) veil.frame(!shadersPending());
  };
  const renderNow = (alpha: number, frameDt: number): void => {
    const running = state === 'play' && world.alive;
    const bolt = renderer.lightning ?? 0;
    lightningEl.style.opacity = bolt > 0.01 ? (bolt * 0.55).toFixed(2) : '0';
    // Free Run follows speed and combos; Story and the dead city follow danger, so the music stays calm on a clear
    // road and builds only when zombies close in or the SUV (or Raj) is hurting.
    const want = mode === 'free' && !map.dead ? Math.min(1, renderer.speedFx * 0.8 + Math.min(world.combo, 6) * 0.035) : threatNow();
    threat += (want - threat) * Math.min(1, frameDt * (want > threat ? 2.5 : 0.5));
    // The same danger drains the picture and closes the dark in round the edges (mood.ts).
    const scary = (mode !== 'free' || !!map.dead) && state === 'play';
    const feel = moodFor(scary ? threat : 0, mode === 'free' ? !map.dead : !driveNight);
    setMood(feel.dread, feel.wonder);
    dreadEl.style.opacity = heart.step(frameDt, feel.dread, calmMotion).toFixed(3);
    // The heart is felt too, once things are bad.
    if (heart.beat && feel.dread > 0.3 && state === 'play') haptics.play('heart', 0.4 + feel.dread * 0.6);
    // The camps and the story's scenes have their own quiet music, whatever the last drive was.
    const talking = !!film || !sc.root.hidden || !el('campBoard').hidden;
    const theme = spot && !endingMusic ? 'night' : themeFor({ mode, base: road.music, night: driveNight, ending: endingMusic, talking, camp: mode === 'foot' && footLevel.layout === 'camp' });
    music.setMood(endingMusic ? 'run' : state === 'menu' ? 'menu' : state === 'over' ? 'over' : 'run', endingMusic || mode === 'free' ? 0 : threat, theme);
    // Music makes room for speech only while the game has any.
    sfx.duck(hasSpeech && (!commsEl.hidden || !sc.root.hidden));
    sfx.setHurt(mode === 'foot' && state === 'play' ? (spot ? hurtLevel(spot.hp, 100) : hurtLevel(foot.hp, foot.maxHp)) : 0);
    sfx.setRoom(mode === 'foot' && !spot && state !== 'menu' ? roomFor(footLevel.layout) : 'none');
    if (mode === 'story') {
      ui.hudFuelFill.style.transform = `scaleX(${world.fuel.toFixed(3)})`;
      ui.hudFuel.classList.toggle('is-low', world.fuel < 0.22);
      noiseFill.style.transform = `scaleX(${world.noise.toFixed(3)})`;
      noiseEl.classList.toggle('is-low', world.noise > 0.7);
    }
    music.setMuffled(state === 'paused');
    drawHudExtras();
    music.update();
    if (cinePlayerPart.cineDone && film) {
      if (!film.car) sfx.setEngine(false, 0);
      // draw() is false once the scene is over. (A dev-only line used to sit between this test and its
      // else, so release builds ended every cut scene on its first frame.)
      const playing = film.draw(Math.min(frameDt, 0.05));
      cinePhone(film.alert);
      // The scene's sound: its effects on cue, the music stepping back under them, the car on screen.
      const ck = film.current as CineName;
      for (const cue of cuesBetween(ck, cinePlayerPart.cineHeard, film.time)) {
        sfx.setPiece(cue.piece);
        feelPiece(cue.piece);
      }
      cinePlayerPart.cineHeard = film.time;
      sfx.setScore(cineMusic(ck, film.time));
      const car = film.car;
      if (car) sfx.setEngine(true, car.rev ?? cineRevs(car.speed), car.id, Math.min(1, Math.abs(car.speed) / 25), ck === 'escape' || ck === 'opening');
      if (import.meta.env.DEV) (window as unknown as { __cineT: number }).__cineT = film.time;
      if (playing) cineCaptions();
      else endCine();
      return;
    }
    if (stage.active && ((staged && !el('scene').hidden) || (boardStaged && !el('campBoard').hidden))) {
      sfx.setEngine(false, 0);
      stage.draw(Math.min(frameDt, 0.05));
      return;
    }
    if (menuBgOn()) {
      sfx.setEngine(false, 0);
      drawMenuBg(frameDt);
      return;
    }
    // Leaving the menus for a drive frees the backdrop.
    if (menuBg.active && state !== 'menu') menuBg.dispose();
    gearbox.update(frameDt, running ? world.speed : 0, running ? world.throttle : 0);
    sfx.setEngine(
      running || state === 'countdown',
      driveRevs(gearbox.rpm, renderer.speedFx, world.throttleMul - 1),
      world.vehicle.id,
      running ? renderer.speedFx : 0,
      road.weather === 'rain' || road.weather === 'drizzle' || road.weather === 'wet',
      1 - damageStage(world.vehicle, world.dents) / 3,
    );
    if (spot && state !== 'menu') {
      sfx.setEngine(false, 0);
      spot.draw(state === 'paused' ? 1 : alpha, state === 'paused' ? 0 : frameDt);
      drawSpotHud(spot);
      return;
    }
    if (mode === 'foot' && state !== 'menu') {
      sfx.setEngine(false, 0);
      foot3d.draw(alpha, state === 'paused' ? 0 : frameDt, foot.weapon);
      ui.hudHpFill.style.transform = `scaleX(${(foot.hp / foot.maxHp).toFixed(3)})`;
      staFill.style.transform = `scaleX(${foot.stamina.toFixed(3)})`;
      staBar.classList.toggle('is-low', foot.stamina < 0.3);
      // The fire button shows only once Raj has the pistol: rounds in the gun | spare.
      const ammoKey = foot.hasPistol ? `${foot.mag}|${foot.ammo}|${foot.reloadT > 0 ? 1 : 0}` : '';
      if (ammoKey !== shownAmmo) {
        shownAmmo = ammoKey;
        fireBtn.hidden = !foot.hasPistol;
        reloadBtn.hidden = !foot.hasPistol || foot.reloadT > 0 || foot.ammo <= 0 || foot.mag >= PISTOL.mag;
        fireAmmo.textContent = `${foot.mag} | ${foot.ammo}`;
        fireLabel.textContent = foot.reloadT > 0 ? t('Reload') : t('Fire');
        fireBtn.classList.toggle('is-empty', foot.mag === 0 && foot.ammo === 0);
      }
      ui.hudHp.classList.toggle('is-low', foot.hp < 30);
      // The stairwell has nothing to find: count the floor instead (4th at the top, ground at the lobby).
      const stairs = foot.level.layout === 'stairwell';
      const floor = stairs ? 3 - stairFlights(foot.level.depth).filter(([a, b]) => foot.y > (a + b) / 2).length : 0;
      const sup = foot.found * 1000 + foot.kills + floor * 100000;
      if (foot.tasks.on) {
        // A mission's own counter: how many, how far along, how long still, or how strong the one with a name.
        const boss = foot.tasks.boss;
        const count = foot.tasks.over ? t('Get out') : `${boss ? `${boss.name}|` : ''}${foot.tasks.count()}`;
        if (count !== storyStripPart.shownCount) {
          storyStripPart.shownCount = count;
          const [who, left] = boss ? count.split('|') : [undefined, count];
          ui.dist.textContent = left!;
          if (foot.tasks.step) ui.hudLabel.textContent = who ?? t(foot.tasks.step.label);
        }
        if (sup !== shownMeters) {
          shownMeters = sup;
          ui.score.textContent = foot.kills ? `Zombies down: ${foot.kills}` : '';
        }
      } else if (sup !== shownMeters) {
        shownMeters = sup;
        const kg = foot.level.killGoal ?? 0;
        ui.dist.textContent = stairs
          ? (floor === 0 ? 'Ground' : `${floor}${['', 'st', 'nd', 'rd'][floor]}`)
          : kg && foot.found >= foot.level.goal ? `${Math.min(foot.kills, kg)} / ${kg}` : `${Math.min(foot.found, foot.level.goal)} / ${foot.level.goal}`;
        updateQuest();
        ui.score.textContent = foot.kills ? `Zombies down: ${foot.kills}` : '';
      }
      if (foot.scrap !== shownCoins) {
        shownCoins = foot.scrap;
        ui.hudCoins.textContent = fmt(shownCoins);
      }
      return;
    }
    renderer.setArmour(lvl(save.upgrades, 'armour'));
    // The ability button: its ring fills with the charge and lights up when it can be used.
    const abilityKey = `${world.vehicle.ability}|${world.activeAbility ? 1 : 0}|${world.charge >= 1 ? 1 : 0}`;
    const charge = Math.round(world.charge * 50) / 50;
    if (abilityKey !== shownAbility || charge !== shownCharge || world.activeAbility) {
      const ui2 = ABILITY_UI[world.vehicle.ability];
      if (abilityKey !== shownAbility) {
        abilityName.textContent = t(ui2.name);
        abilityBtn.style.setProperty('--tint', ui2.tint);
        abilityBtn.setAttribute('aria-label', `${t(ui2.name)} (Space)`);
        abilityBtn.classList.toggle('is-on', world.activeAbility !== null);
        abilityBtn.classList.toggle('is-ready', world.charge >= 1 && world.activeAbility === null);
      }
      shownAbility = abilityKey;
      shownCharge = charge;
      abilityBtn.style.setProperty('--c', world.activeAbility ? (world.abilityT / ABILITY.time[world.activeAbility]).toFixed(2) : charge.toFixed(2));
    }
    if (state !== 'menu') updateDash(frameDt);
    const slow = state === 'over' && world.endReason === 'wreck' && world.crashT < SLOWMO_TIME ? SLOWMO_SCALE : 1;
    renderer.draw(alpha, state === 'paused' ? 0 : frameDt * slow, state === 'play', state === 'menu' ? (garageOpen ? 'garage' : 'menu') : 'game');
    const fx = Math.round(renderer.speedFx * 100) / 100;
    if (fx !== shownFx) {
      shownFx = fx;
      ui.speedfx.style.opacity = String(fx);
    }
    const meters = Math.floor(world.dist);
    if (state !== 'menu' && state !== 'over' && meters !== shownMeters) {
      shownMeters = meters;
      const n = inCampaign ? node() : undefined;
      // Out from the camp and back, the road behind them is done: count down what is left of this drive.
      ui.dist.textContent = n?.kind === 'drive' && n.alone ? `${Math.max(0, n.km * (1 - (world.dist + driveOffset) / driveMetres(n))).toFixed(1)} km` : inCampaign ? `${kmLeft()} km` : formatDistance(world.dist);
    }
    const beaconShow = beaconOn && inCampaign && state === 'play';
    if (beaconEl.hidden === beaconShow) beaconEl.hidden = !beaconShow;
    if (beaconShow) {
      // The HUD light brightens each time the beam swings round to face the SUV.
      const f = Math.round(((renderer as { beaconFacing?: number }).beaconFacing ?? 0) * 20) / 20;
      if (f !== shownBeacon) {
        shownBeacon = f;
        beaconEl.style.setProperty('--beam', String(f));
      }
    }
    if (world.coinCount !== shownCoins) {
      shownCoins = world.coinCount;
      ui.hudCoins.textContent = fmt(shownCoins);
    }
    const pw = world.powerT;
    const fare = world.fare;
    const powKey = `${world.shield ? 'S' : ''}${Math.ceil(pw.magnet)}|${Math.ceil(pw.double)}|${Math.ceil(pw.nitro)}|${fare ? `${Math.ceil(fare.timeLeft)}:${Math.ceil((fare.dropY - world.dist) / 10)}` : ''}`;
    if (powKey !== shownPowers) {
      shownPowers = powKey;
      const chips: string[] = [];
      const chip = (k: PowerKind, label: string): string => `<span class="power-chip" style="--c:${POWER_COLOURS[k]}"><i></i>${label}</span>`;
      if (world.shield) chips.push(chip('shield', 'Shield'));
      if (pw.magnet > 0) chips.push(chip('magnet', `Magnet ${Math.ceil(pw.magnet)}`));
      if (pw.double > 0) chips.push(chip('double', `×2 coins ${Math.ceil(pw.double)}`));
      if (pw.nitro > 0) chips.push(chip('nitro', `Nitro ${Math.ceil(pw.nitro)}`));
      if (fare) chips.push(`<span class="power-chip fare-chip${fare.timeLeft < 6 ? ' is-low' : ''}" style="--c:#3ad17a"><i></i>${t('Fare')} ${Math.max(0, Math.ceil(fare.timeLeft))} s · ${Math.max(0, Math.round((fare.dropY - world.dist) / 10) * 10)} m</span>`);
      hudPowers.innerHTML = chips.join('');
    }
    if (state !== 'menu' && state !== 'over' && world.score !== shownScore) {
      shownScore = world.score;
      ui.score.textContent = `Score ${shownScore.toLocaleString('en-IN')}`;
    }
    if (world.combo !== shownCombo) {
      shownCombo = world.combo;
      ui.combo.hidden = world.combo < 2;
      if (world.combo >= 2) {
        ui.combo.textContent = `Combo ×${world.combo}`;
        replay(ui.combo, 'combo');
      }
    }
    if (world.dents !== shownDents) {
      shownDents = world.dents;
      const parts = ui.dents.children;
      for (let i = 0; i < parts.length; i++) parts[i]!.classList.toggle('is-lost', i >= world.dents);
      ui.dents.setAttribute('aria-label', `${world.dents} of ${world.vehicle.dents} dents left`);
    }
  };

  // The dent icons match the vehicle's dent count.
  function buildDents(): void {
    ui.dents.textContent = '';
    for (let i = 0; i < world.vehicle.dents; i++) {
      const s = document.createElement('span');
      s.className = 'dent';
      ui.dents.appendChild(s);
    }
    shownDents = -1;
  }
  buildDents();

  show(ui.menu);
  // A brand-new player gets the How to play guide first.
  if (!save.settings.guideSeen && save.runs === 0) openGuide();
  // Performance: adaptive resolution keeps frames on target; if High graphics still cannot keep up
  // with the resolution at its floor, drop to Low once.
  let perf = new PerfWatch();
  const watchFrame = (frameDt: number): void => {
    const target = 1 / save.settings.fps;
    if (save.settings.showFps && fpsMeter.feed(frameDt)) {
      fpsEl.textContent = `${fpsMeter.fps} fps · ${fpsMeter.worst} ms · ${Math.round(dynRes.scale * 100)}%`;
    }
    if (save.settings.res !== 'auto') return;
    // Frames spent building a place or making its shaders say nothing about how fast it draws.
    const scale = dynRes.feed(frameDt, target, !document.hidden && booted && !veil.on && !shadersPending(), state === 'menu');
    if (scale !== null) renderer.setRenderScale(scale);
    // On foot too: the levels share the road's renderer, so a step down applies at once and nothing is rebuilt mid-level.
    const active = state === 'play' && (mode === 'free' || mode === 'story' || mode === 'foot') && !document.hidden;
    if (save.settings.graphics === 'low' || save.settings.autoLow || !dynRes.atFloor) return;
    if (perf.feed(frameDt, active, target)) {
      // One step at a time: Ultra drops to High first, High to Medium, and only then to Low.
      if (ultraOn()) {
        perf = new PerfWatch();
        setGfx('high');
        flash(t('Graphics set to High for smoother play'), 2600);
        return;
      }
      const next = save.settings.graphics === 'high' ? 'medium' : 'low';
      if (next === 'low') save.settings.autoLow = true;
      else perf = new PerfWatch();
      setGfx(next);
      flash(next === 'low' ? t('Graphics set to Low for smoother play') : t('Graphics set to Medium for smoother play'), 2600);
    }
  };
  /** The background bed for what is on screen: rain, wind, surf or the camp. */
  const roadBed = (r: MapDef): AmbienceMix => {
    const t = r.style.terrain;
    return {
      rain: r.weather === 'rain' ? 1 : r.weather === 'drizzle' ? 0.45 : 0,
      wind: r.weather === 'snow' ? 0.9 : t === 'ghat' ? 0.4 : t === 'highway' ? 0.6 : 0.25,
      hills: t === 'ghat' ? 0.6 : 0,
      city: r.style.outbreak && t === 'city' ? 0.7 : 0,
      sea: t === 'coast' || r.style.lake ? 0.7 : 0,
    };
  };
  const updateAmbience = (): void => {
    let mix: AmbienceMix = {};
    if (film && !el('cine').hidden) {
      mix = cineBed(film.current as CineName, film.time);
    } else if (!el('scene').hidden || !el('campBoard').hidden) {
      const bg = el('campBoard').hidden ? sceneBgNow : 'camp';
      mix = bg === 'camp' ? { camp: 0.9, wind: 0.2 } : bg === 'dawn' ? { wind: 0.4, camp: 0.3 } : bg === 'garage' || bg === 'building' ? { rain: 0.3, city: camp() ? 0 : 0.35 } : bg === 'jetty' ? { sea: 0.8, wind: 0.3 } : bg === 'bridge' ? { sea: 0.35, wind: 0.5 } : doorBed(bg ?? '', el('campBoard').hidden ? sc.place.textContent ?? '' : '') ?? roadBed(road);
    } else if (state === 'menu') {
      // The rainy street behind the main menu.
      mix = !ui.menu.hidden && menuBg.active ? { rain: 0.5, wind: 0.2 } : {};
    } else if (spot) {
      mix = spot.bed();
    } else if (mode === 'foot') {
      // (In tenths, so the beds are not turned every frame.)
      mix = footBed(foot.level, Math.round(foot.tasks.sunrise * 10) / 10);
    } else {
      mix = roadBed(road);
    }
    ambience.set(mix);
  };
  startLoop(update, (alpha, frameDt) => {
    // Resolution changes first: resizing the canvas clears it, so a change made after drawing
    // would show one blank frame (a black flash) before the next one is drawn.
    watchFrame(frameDt);
    render(alpha, frameDt);
    lane.update(frameDt);
    watchSave();
    updateAmbience();
  }, () => save.settings.fps);
  // The loading card goes once the first frames are on screen, shaders and all.
  const lift = (): void => {
    if (shadersPending()) {
      requestAnimationFrame(lift);
      return;
    }
    booted = true;
    const card = el('loading');
    card.classList.add('is-done');
    window.setTimeout(() => (card.hidden = true), 400);
  };
  requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(lift)));
  if (store.restored) notice('Save repaired', 'Your save was damaged, so the copy kept beside it was opened.');
  if (store.newer) notice('Save from a newer version', 'This save was made by a newer version of the game. It is kept safe, and comes back when you open that version. This version starts its own save.');
}

try {
  boot();
} catch (err) {
  showError(err);
}

// Offline play: the normal build registers a service worker; the one-file preview does not.
if (import.meta.env.PROD && import.meta.env.MODE !== 'single' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('Offline cache unavailable', err));
  });
}
