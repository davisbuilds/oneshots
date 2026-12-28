/** What an hour on a clock at the camera comes to on a clock far away; rate is dτ/dt. */
export function farTime(rate) {
  if (!(rate > 0)) return 'No signal from here gets out';
  const minutes = Math.round(60 / rate);
  const days = minutes / 1440;
  const far = days >= 730 ? `${Math.round(days / 365.25)} years` : days >= 2 ? `${Math.round(days)} days` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  return `One hour here is ${far} far away`;
}

const VIEWS = {
  deep: 'The arch over the dark is the far side of the disk. Its light bends up and over the hole to reach you.',
  plane: 'Low over the gas. It glows brighter and bluer where it races toward you.',
  polar: 'Straight down. The gas ends at the last stable orbit. Raise the spin and it creeps inward.',
  skim: 'This close, light itself can circle the hole. The gas seems to bend up around the dark.',
};

/** One plain sentence about what the visitor is looking at. */
export function describe({ rays, inside, motion, view }) {
  if (inside) return 'You are below the event horizon. From here every path, even for light, leads further in.';
  if (rays) return 'Blue light escapes, red falls in, and yellow swings right round the hole. Move the aim to find the edge.';
  if (motion === 'fall') return 'Free fall: no engine and no force. The sky stays open around you all the way down.';
  if (motion === 'orbit') return 'Riding a circular orbit. Your speed crowds the light ahead of you and brightens it.';
  return VIEWS[view] ?? 'The thin ring around the dark is light that has bent right round the hole before reaching you.';
}
