import './ui/styles.css';
import { createWorld } from './scene/world.js';
import { createJ24 } from './scene/j24.js';
import { createBoatView } from './scene/boatView.js';
import { createFollowCamera } from './scene/camera.js';
import { createMarks } from './scene/marks.js';
import { createAids } from './scene/aids.js';
import { createPartAnchors } from './scene/partAnchors.js';
import { createHighlighter } from './scene/highlight.js';
import { createSession } from './sim/session.js';
import { DIFFICULTY, FREE_SAIL } from './data/difficulty.js';
import { bearingTo } from './rules/navigation.js';
import { wrap180 } from './rules/angles.js';
import { createInput } from './ui/input.js';
import { createHud } from './ui/hud.js';
import { createWindPanel } from './ui/windPanel.js';
import { createStepsPanel } from './ui/steps.js';
import { createCourseMap } from './ui/courseMap.js';
import { makeMovable } from './ui/panels.js';
import { inIrons } from './rules/irons.js';
import { isTouch, createTouchControls } from './ui/touch.js';
import { createQuizPanel } from './ui/quizPanel.js';
import { createReview } from './ui/review.js';
import { createMenu } from './ui/menu.js';
import { createLearn } from './ui/learn.js';
import { loadProgress, saveProgress, recordCourse } from './ui/progress.js';

const STEP = 1 / 60;

const canvas = document.getElementById('view');
const hudRoot = document.getElementById('hud');

const world = createWorld(canvas);
const j24 = createJ24();
world.scene.add(j24.group);
const boatView = createBoatView(j24, world.seaHeight);
const followCamera = createFollowCamera(world.camera, canvas);
const marks = createMarks(world.scene, world.seaHeight);
const aids = createAids(world.scene, j24);
const highlighter = createHighlighter(j24);

const progress = loadProgress();

// A boat sails by itself behind the start screen until an outing is chosen.
let session = createSession({ course: null, settings: FREE_SAIL });
let screen = 'menu'; // 'menu' | 'sailing' | 'review' | 'learn'
let paused = false;

// The panels fill the overlay first; everything else is then added to it.
const touch = isTouch();
const hud = createHud(hudRoot, {
  onSheet: (name, action, on) => input.sheet(name, action, on),
  onLeave: () => showMenu(),
  onResume: () => input.press('Escape'),
});
const windPanel = createWindPanel(hudRoot);
const stepsPanel = createStepsPanel(hudRoot);
const courseMap = createCourseMap(hudRoot);
// On a phone the panels have fixed places; only the chart folds away, and it starts folded.
if (touch) makeMovable(hudRoot.querySelector('.coursemap'), 'chart-touch', 'Chart', { fixed: true, startMin: true });
else for (const [selector, id, title] of [
  ['.windpanel', 'wind', 'Wind'],
  ['.status', 'status', 'Sailing'],
  ['.numbers', 'numbers', 'Numbers'],
  ['.help', 'keys', 'Keys'],
  ['.ropes', 'ropes', 'Sheets'],
  ['.steps', 'steps', 'Tack and gybe'],
  ['.coursemap', 'chart', 'Chart'],
]) makeMovable(hudRoot.querySelector(selector), id, title);
const quizPanel = createQuizPanel(hudRoot, {
  onAnswer: (option) => {
    const result = session.answer(option);
    progress.quiz.asked += 1;
    if (result.correct) progress.quiz.right += 1;
    saveProgress(progress);
    return result;
  },
  onContinue: () => session.resume(),
});
const review = createReview(hudRoot, {
  onAgain: () => start(session.course),
  onMenu: () => showMenu(),
});
const learn = createLearn(hudRoot, {
  anchors: createPartAnchors(j24),
  onHighlight: (names) => highlighter.set(names),
  onExit: () => showMenu(),
  stats: progress.parts,
  onStatsChanged: () => saveProgress(progress),
});
const menu = createMenu(hudRoot, { onStart: start, onLearn: startLearning });
const input = createInput({
  onToggleDiagram: () => windPanel.toggleDiagram(),
  onTogglePause: () => {
    if (screen !== 'sailing') return;
    paused = !paused;
    hud.setPaused(paused);
  },
  onCall: (type) => session.call(type),
});

const touchControls = touch
  ? createTouchControls(hudRoot, { input, onToggleDiagram: () => windPanel.toggleDiagram() })
  : null;

const locked = () => paused || screen !== 'sailing' || Boolean(session.quiz);

function setPaused(value) {
  paused = value;
  hud.setPaused(value);
}

/** Start a course, or free sail when course is null. */
function start(course) {
  session = createSession({
    course,
    settings: course ? DIFFICULTY[course.level] : FREE_SAIL,
    quizStats: progress.quiz,
  });
  screen = 'sailing';
  setPaused(false);
  marks.set(course);
  courseMap.set(course);
  windPanel.setDiagramAllowed(session.settings.diagram);
  windPanel.close();
  quizPanel.hide();
  hud.clearToast();
  hud.setHelpOpen(!course);
  followCamera.reset();
  menu.hide();
  review.hide();
  hudRoot.classList.remove('covered');
  if (course) hud.toast('Cross the start line between the committee boat and the pin: the clock starts there. Then leave every mark to port.');
  expose();
}

/** Learn the boat: the boat sits still, sails set, and the camera circles it. */
function startLearning() {
  session = createSession({ course: null, settings: FREE_SAIL });
  session.boat.speed = 0;
  screen = 'learn';
  setPaused(false);
  marks.set(null);
  courseMap.set(null);
  menu.hide();
  followCamera.reset();
  followCamera.set({ azimuth: 55, elevation: 14, distance: touch ? 13 : 17 });
  learn.show();
  expose();
}

function showMenu() {
  if (screen === 'learn') {
    // Sail on behind the start screen again.
    session = createSession({ course: null, settings: FREE_SAIL });
    followCamera.reset();
  }
  learn.hide();
  screen = 'menu';
  setPaused(false);
  quizPanel.hide();
  review.hide();
  windPanel.close();
  hudRoot.classList.add('covered');
  menu.show(progress);
}

function handle(events) {
  for (const event of events) {
    if (event.type === 'mistake') {
      hud.toast(event.text, 'bad');
    } else if (event.type === 'start') {
      hud.toast(`You are across the line and the clock is running. Head for the ${event.next.name}.`, 'good');
    } else if (event.type === 'mark') {
      const onward = event.next.type === 'finish' ? 'the finish line' : `the ${event.next.name}`;
      hud.toast(`${event.target.name} rounded. Now for ${onward}.`, 'good');
    } else if (event.type === 'hint') {
      hud.toast(event.text, 'bad');
    } else if (event.type === 'approach') {
      hud.toast(event.text, 'advice');
    } else if (event.type === 'manoeuvre-complete') {
      if (!event.manoeuvre.mistakes.length) hud.toast(`Clean ${event.manoeuvre.type}.`, 'good');
    } else if (event.type === 'quiz') {
      quizPanel.show(event.question);
    } else if (event.type === 'finish') {
      recordCourse(progress, session.course.id, session.stats.time);
      screen = 'review';
      hudRoot.classList.add('covered');
      review.show(session);
    }
  }
}

function expose() {
  if (import.meta.env.DEV) {
    window.sim = { session, boat: session.boat, wind: session.wind, j24, camera: followCamera, start };
  }
}

showMenu();
expose();

let last = performance.now();
let accumulator = 0;
let time = 0;
const focus = { x: 0, z: 0, heading: 0, speed: 0 };

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const { boat, wind, settings } = session;

  input.handlePresses(boat, locked());
  const running = !paused && screen !== 'review' && screen !== 'learn';
  if (running) {
    accumulator += dt;
    while (accumulator >= STEP) {
      if (screen === 'sailing' && !session.quiz) input.apply(boat, STEP);
      const events = session.step(STEP);
      if (screen === 'sailing') handle(events);
      accumulator -= STEP;
    }
    time += dt;
  }
  const moving = running && !session.quiz;

  focus.x = boat.x;
  focus.z = -boat.y;
  focus.heading = boat.heading;
  focus.speed = boat.speed;
  const alive = moving || screen === 'learn';
  if (screen === 'learn') time += dt;
  world.update(alive ? dt : 0, wind, focus);
  boatView.update(boat, alive ? dt : 0, time);
  followCamera.update(focus, boat.heading, dt);

  const sailing = screen === 'sailing';
  const m = session.manoeuvre;
  const inHand = m && !m.complete && !m.cancelled;
  const nextStep = inHand && settings.steps === 'guided' ? m.nextStep() : null;
  const target = session.target();

  marks.update(time, {
    target,
    targetIndex: session.targetIndex,
    showArrow: settings.roundingAdvice !== 'hidden',
  }, world.camera);
  aids.update({
    boat,
    wind,
    showNoGo: sailing && settings.noGoOnWater,
    route: sailing ? session.route() : null,
    part: sailing && nextStep ? nextStep.part : null,
    time,
  });

  hudRoot.classList.toggle('asking', sailing && Boolean(session.quiz));
  if (sailing) {
    const labels = settings.labels === 'on' || (settings.labels === 'quiz-hidden' && !session.quiz);
    hud.update(boat, wind, {
      labels,
      trimMarkers: settings.trimMarkers,
      windDirection: !settings.variableWind,
      // Stuck in irons, getting out comes before the next step of the turn.
      tip: nextStep && !inIrons(boat) ? `Next: ${nextStep.label}` : null,
      target,
      targetNote: session.targetNote(),
      distance: session.distanceToTarget(),
    }, dt);
    windPanel.update(boat, target ? wrap180(bearingTo(boat, target) - boat.heading) : null);
    stepsPanel.update(session, running ? dt : 0);
    touchControls?.update(boat);
    courseMap.update(session);
  }

  learn.update(world.camera);

  world.renderer.render(world.scene, world.camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
