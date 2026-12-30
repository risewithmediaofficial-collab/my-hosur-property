import { useEffect, useRef, useState } from "react";
import dune from "./dune.json";

function Wave() {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    let frame;
    let time = 0;
    let last = 0;
    const rawPaths = Array.isArray(dune?.paths) ? dune.paths : [];
    const paths = rawPaths.map((p) => new Path2D(p));
    const image = new Image();
    image.src =
      "https://assets.21st.dev/42nd/studio/4f7b8f6e80709e170d92e0b0cdcc9ed3a3d6b6b9ba3f15db9eec7ae7093e109d/assets/wave-gradient.webp";

    function draw(now) {
      frame = requestAnimationFrame(draw);
      time += 0.2;
      if (now - last < 1000 / 30 || !image.complete) return;
      last = now;
      const width = canvas.clientWidth;
      const height = 290;
      const scale = width >= 1920 ? 1.75 : 1.5;
      if (canvas.width !== width * 2) {
        canvas.width = width * 2;
        canvas.height = 580;
      }
      const tx = width / 2 - (dune.width * scale) / 2 - width * 0.05;
      const ty = height / 2 - (dune.height * scale) / 2 - height * 0.82;
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.translate(tx, ty);
      ctx.scale(scale, scale);
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 0.8 / scale;
      const combined = new Path2D();
      paths.forEach((p, i) => {
        const m = new DOMMatrix();
        m.translateSelf(
          Math.sin((time + i * 10) * 0.02) * 15,
          Math.cos((time + i * 10) * 0.015) * 10
        );
        const z = 1 + Math.sin((time + i * 5) * 0.01) * 0.05;
        m.scaleSelf(z, z);
        combined.addPath(p, m);
      });
      ctx.stroke(combined);
      ctx.globalCompositeOperation = "source-in";
      ctx.drawImage(image, -tx / scale, -ty / scale, width, height);
    }

    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  return <canvas className="wave" ref={ref} aria-hidden="true" />;
}

function Arrow({ left = false, small = false }) {
  return (
    <svg
      width={small ? 24 : 32}
      height={small ? 24 : 32}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="arrow-gradient">
          <stop stopColor="#8358ef" />
          <stop offset="1" stopColor="#156ef5" />
        </linearGradient>
      </defs>
      {small && <circle cx="12" cy="12" r="11" stroke="#36328f" strokeWidth="1.5" />}
      <path
        d={
          small
            ? "M6.5 12h10m-4-4 4 4-4 4"
            : left
            ? "M21 12H3m7-8-8 8 8 8"
            : "M3 12h18m-7-8 8 8-8 8"
        }
        stroke={small ? "#36328f" : "url(#arrow-gradient)"}
        strokeWidth={small ? 1.4 : 1.5}
      />
    </svg>
  );
}

export default function CustomerStories({
  stories = [],
  heading = "Happy Clients & Verified Handovers",
}) {
  const totalStories = stories.length || 1;
  const baseOffset = totalStories * 4;
  const [offset, setOffset] = useState(baseOffset);
  const [hover, setHover] = useState(null);
  const [size, setSize] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : 1280
  );
  const [moving, setMoving] = useState(false);
  const [activeStory, setActiveStory] = useState(null);
  const track = useRef(null);
  const start = useRef(null);
  const dragged = useRef(false);

  const mobile = size < 640;
  const width = mobile ? 250 : 420;
  const gap = mobile ? 12 : 40;
  const step = width + gap;
  const count = Math.max(1, Math.floor((size + gap) / step));
  const left = (size - (count * width + (count - 1) * gap)) / 2;

  useEffect(() => {
    const fn = () => setSize(window.innerWidth);
    window.addEventListener("resize", fn);
    return () => window.removeEventListener("resize", fn);
  }, []);

  const move = (n) => {
    if (moving) return;
    setHover(null);
    setMoving(true);
    setOffset((v) => v + n);
    setTimeout(() => setMoving(false), 310);
  };

  const finish = () => {
    if (offset >= baseOffset * 2 || offset < baseOffset) {
      if (track.current) {
        track.current.style.transition = "none";
      }
      setOffset((v) => ((((v - baseOffset) % totalStories) + totalStories) % totalStories) + baseOffset);
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (track.current) track.current.style.transition = "";
        })
      );
    }
  };

  if (!stories.length) return null;

  return (
    <section className="customer-stories" aria-label="Customer stories">
      <div className="heading">
        <h2>{heading}</h2>
        <div className="controls">
          <button type="button" aria-label="Previous items" onClick={() => move(-count)}>
            <Arrow left />
          </button>
          <button type="button" aria-label="Next items" onClick={() => move(count)}>
            <Arrow />
          </button>
        </div>
      </div>

      <div
        className="carousel"
        onPointerDown={(e) => {
          dragged.current = false;
          start.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          if (start.current) {
            const dx = e.clientX - start.current.x;
            if (Math.abs(dx) > 30) {
              dragged.current = true;
              move(dx < 0 ? count : -count);
            }
            start.current = null;
          }
        }}
      >
        <div
          className="track"
          ref={track}
          style={{ transform: `translateX(${left - offset * step}px)` }}
          onTransitionEnd={finish}
        >
          {Array.from({ length: totalStories * 12 }, (_, i) => {
            const story = stories[i % totalStories];
            const visible = i >= offset && i < offset + count;
            return (
              <article
                key={i}
                className={
                  "story " +
                  (hover === i ? "selected" : "") +
                  (hover !== null && hover !== i ? " dimmed" : "")
                }
                style={{ width, marginRight: gap }}
                onMouseEnter={() => visible && setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => visible && setHover(i)}
                onBlur={() => setHover(null)}
              >
                <button
                  type="button"
                  className="story-trigger"
                  tabIndex={visible ? 0 : -1}
                  aria-label={story.name}
                  onClick={(e) => {
                    if (dragged.current) {
                      e.preventDefault();
                      return;
                    }
                    if (!visible) {
                      e.preventDefault();
                      move(i < offset ? -1 : 1);
                      return;
                    }
                    setActiveStory(story);
                  }}
                >
                  <div className="image-wrap">
                    <img
                      src={story.image}
                      alt={`${story.name} - Happy Client of MyHosurProperty`}
                      width={420}
                      height={250}
                      loading="lazy"
                      decoding="async"
                      className={story.imageClass || ""}
                      draggable="false"
                    />
                  </div>
                  <p className="story-meta">
                    {story.role} • {story.location}
                  </p>
                  <p>{story.title || `${story.name} — ${story.project}`}</p>
                  <span className="read">
                    <Arrow small />
                    Read the story
                  </span>
                </button>
              </article>
            );
          })}
        </div>
      </div>

      <Wave />

      {activeStory && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveStory(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-5 sm:p-6 shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="overflow-hidden rounded-xl aspect-[16/10] bg-slate-100">
              <img
                src={activeStory.image}
                alt={activeStory.name}
                className={`h-full w-full object-cover ${activeStory.imageClass || "object-center"}`}
              />
            </div>
            <div className="mt-4">
              <span className="inline-block rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
                {activeStory.tag || "Verified Deal"}
              </span>
              <h3 className="mt-2 text-xl font-bold text-slate-900">{activeStory.name}</h3>
              <p className="text-xs font-semibold text-slate-500">
                {activeStory.role} • {activeStory.project} • {activeStory.location}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-slate-700">
                “{activeStory.quote}”
              </p>
              <button
                type="button"
                onClick={() => setActiveStory(null)}
                className="mt-5 w-full rounded-xl bg-navy py-2.5 text-sm font-bold text-white hover:opacity-95"
              >
                Close Story
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
