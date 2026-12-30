/**
 * Moves a home page clip through its timeline (lib/clip-kit.ts): every
 * animation in it starts at the same moment, so one time fits them all.
 */
export interface ClipPlayer {
  /** Its length in ms; 0 when nothing in it moves (reduced motion). */
  readonly duration: number;
  /** In ms from its start. */
  time: number;
  play(): void;
  pause(): void;
  /** Calls `done` each time it reaches its end. */
  onEnd(done: () => void): void;
}

/** Takes over the clip inside `root`, stopped at its first frame. */
export function clipPlayer(root: Element): ClipPlayer {
  const animations = root
    .getAnimations({ subtree: true })
    .filter((animation) => (animation as CSSAnimation).animationName?.startsWith("hc-"));
  const clock = animations.find(
    (animation) => (animation as CSSAnimation).animationName === "hc-clock",
  );
  const endOf = (animation: Animation) =>
    Number(animation.effect?.getComputedTiming().endTime ?? 0);

  const player: ClipPlayer = {
    duration: clock ? endOf(clock) : 0,
    get time() {
      return Number(clock?.currentTime ?? 0);
    },
    set time(ms) {
      for (const animation of animations) {
        animation.pause();
        animation.currentTime = ms;
      }
    },
    play() {
      // Playing an animation that is past its end would start it over
      for (const animation of animations) {
        if (Number(animation.currentTime) < endOf(animation)) animation.play();
      }
    },
    pause() {
      for (const animation of animations) {
        if (animation.playState === "running") animation.pause();
      }
    },
    onEnd(done) {
      root.addEventListener("animationend", (event) => {
        if ((event as AnimationEvent).animationName === "hc-clock") done();
      });
    },
  };
  player.time = 0;
  return player;
}
