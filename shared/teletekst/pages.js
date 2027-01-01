// The Quiztekst pages, shared by the TV and the phones. `paper` and `ink` colour the banner.
// Page 702 only says what it is once the answer is out.
export const PAGES = {
  101: { banner: 'NEWS', name: 'News', paper: 'b', ink: 'y' },
  226: { banner: 'TV GUIDE', name: 'TV guide', paper: 'r', ink: 'y' },
  702: { banner: 'PAGE 702', name: 'Page 702', paper: 'b', ink: 'c', reveal: 'WEATHER' },
  888: { banner: 'SUBTITLES', name: 'Subtitles', paper: 'g', ink: 'k' },
};

/** The four colour keys of the remote. The letters are there for anyone who can't tell the colours apart. */
export const KEYS = [
  { ink: 'r', letter: 'A', name: 'Red' },
  { ink: 'g', letter: 'B', name: 'Green' },
  { ink: 'y', letter: 'C', name: 'Yellow' },
  { ink: 'c', letter: 'D', name: 'Cyan' },
];
