import Link from "next/link";
import Headstock from "../../components/illustrations/Headstock";
import Record from "../../components/illustrations/Record";
import HomeUmbrella from "../../components/illustrations/HomeUmbrella";
import HomeStar from "../../components/illustrations/HomeStar";
import HeroPhotos from "../../components/HeroPhotos";
import HomeVideos from "../../components/HomeVideos";
import { pageMetadata } from "../../lib/seo.mjs";
import "./home.css";

// Title, description, canonical, Open Graph and twitter card: lib/seo.mjs.
// No page JSON-LD: the layout's site graph covers the home page.
export const metadata = pageMetadata("main", "/");

// The hero photo is the page's LCP image: preloaded at high priority, with its
// intrinsic size set so nothing shifts while it loads.
const HERO = {
  src: "/images/personal/allen-playing-red-gibson-waterfront.jpg",
  width: 600,
  height: 600,
  alt: "Allen playing his red Gibson on the Bribie Island waterfront",
  caption: "Light Jazz, favourite memories",
};

// The hero photo cross-fades through these after the page loads
// (components/HeroPhotos.jsx). Each is cropped to the frame's 10:9;
// position keeps the subject in view in the narrower 3:2 crop on phones.
// The caption is printed under the photo and read by the page reader.
const HERO_PHOTOS = [
  HERO,
  {
    src: "/images/personal/allen-grey-hat-on-stage.jpg",
    width: 720,
    height: 648,
    alt: "Allen in a grey hat, playing guitar on a darkened stage",
    position: "50% 20%",
    caption: "Big conference night",
  },
  {
    src: "/images/personal/allen-red-gibson-bigsby-close-up.jpg",
    width: 720,
    height: 648,
    alt: "Close-up of Allen's hands on his red Gibson with its Bigsby tremolo",
    position: "50% 55%",
    caption: "Allen with his extendable tremolo arm",
  },
  {
    src: "/images/personal/allen-black-hat-at-venue.jpg",
    width: 720,
    height: 648,
    alt: "Allen in a black hat, smiling as he plays at a venue",
    position: "50% 30%",
    caption: "\u201CLove is in the air\u201D on Bribie.",
  },
];

// The venue handbill: each name printed in one of the two inks, at one of
// three sizes, set in three lines (the fourth field starts a line), so the
// list reads as a letterpress bill rather than a row of tags.
const VENUES = [
  ["Solander Bowls", "l", "r", true],
  ["Sunset Pier Cafe", "m", "b"],
  ["Cafe 191", "m", "r"],
  ["Coffee Club", "s", "b", true],
  ["Steakout Pizzeria", "l", "r"],
  ["The Jetty", "m", "b"],
  ["Pacific Hbr Golf", "s", "r"],
  ["Bowls Club", "m", "r", true],
  ["Sandstone Tavern", "l", "b"],
  ["Bribie Island Golf", "m", "r"],
];

// The "Videos" band (components/HomeVideos.jsx): one player that plays these
// in order, each starting when the one before ends. Each clip is a 720p copy
// of the file Allen sent, with a poster frame and a captions track. The home
// page music makes way while they play and comes back when they stop.
// "Fly Me To The Moon" joins them here once Allen exports it as an mp4.
const VIDEOS = [
  {
    src: "/videos/allen-take-five.mp4",
    poster: "/videos/allen-take-five-poster.jpg",
    captions: "/videos/allen-take-five.en.vtt",
    width: 1280,
    height: 720,
    title: "Take Five",
    credit: "Allen, playing live",
    label:
      "Allen playing Take Five live on his red Gibson. The camera moves from a venue poster reading “Allen & Ann” to Allen on stage in a black hat, then to the diners. Video, 17 seconds, captioned.",
  },
  {
    src: "/videos/allen-satin-doll.mp4",
    poster: "/videos/allen-satin-doll-poster.jpg",
    captions: "/videos/allen-satin-doll.en.vtt",
    width: 1280,
    height: 720,
    title: "Satin Doll",
    credit: "Allen, playing live",
    label:
      "Allen playing Satin Doll on stage in a black hat, on his red Gibson. On-screen titles read “Satin Doll” and “Guitarist Allen Gillon”, then a close-up of his hands reads “featuring the Trini Lopez ES-335 Gibson Classic Guitar”. Video, 16 seconds, captioned.",
  },
];

export default function Page() {
  return (
    <div className="home">
      {/* React hoists this into <head>. */}
      <link rel="preload" as="image" href={HERO.src} fetchPriority="high" />
      <header className="home-hero band">
        <h1 className="script" data-reader-inline>
          <span className="home-name">Allen</span> <span className="home-name">Gillon</span>
        </h1>
        <div className="home-photo">
          <HeroPhotos photos={HERO_PHOTOS} />
        </div>
        <p className="home-intro">
          Allen plays smooth guitar memories in restaurants on Bribie Island. Visiting diners have commented that his music is &ldquo;beautiful&rdquo; and &ldquo;unforgettable&rdquo;.
        </p>
      </header>

      <nav className="home-doorways band" aria-label="Allen's music">
        <div className="home-doors">
          <Link prefetch={false} className="door" href="/hire">
            <Headstock className="door-art door-art--headstock" draw />
            <span className="door-word">Bookings</span>
            <span className="door-line">Solo guitar for restaurants and private bookings</span>
          </Link>
          <Link prefetch={false} className="door" href="/music">
            <Record className="door-art door-art--record" draw delay={150} />
            <span className="door-word">Albums</span>
            <span className="door-line">Play/download plus original songs</span>
          </Link>
        </div>
      </nav>

      <section className="home-videos band" aria-labelledby="home-videos-title" data-reader-skip>
        <h2 id="home-videos-title" className="script">
          Videos
        </h2>
        <HomeVideos videos={VIDEOS} />
      </section>

      <section className="home-bill band" aria-labelledby="home-bill-title" data-reader-skip>
        <div className="bill">
          <h2 id="home-bill-title" className="bill-title">
            Venues
          </h2>
          <ul className="bill-venues">
            {VENUES.map(([name, size, ink, lineStart]) => (
              <li key={name} className={`bill-${size} bill-${ink}${lineStart ? " bill-nl" : ""}`}>
                {!lineStart && <HomeStar className="bill-star" />}
                <span>{name}</span>
              </li>
            ))}
          </ul>
        </div>
        <HomeUmbrella className="bill-umbrella" draw />
      </section>

      <section className="home-quote band" aria-label="From the audience" data-reader-skip>
        <figure>
          <span className="home-quote-mark" aria-hidden="true">&ldquo;</span>
          <blockquote>
            <p>Popped into the Banksia Beach Art Centre Cafe last Tuesday for their delicious coffee and cakes. Not only did I get that, but was also entertained by solo guitarist Allen Gillon, playing some terrific instrumental music, oldies but goodies. Thoroughly enjoyed it all.</p>
          </blockquote>
          <figcaption>
            <cite>Jan Hanson</cite>
          </figcaption>
        </figure>
        <p className="home-reviews">
          <Link prefetch={false} href="/reviews">See Friendly reviews</Link>
        </p>
      </section>

    </div>
  );
}
