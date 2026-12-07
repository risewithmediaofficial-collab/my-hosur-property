import { useEffect, useRef } from "react";
import useLowMotionDevice from "./useLowMotionDevice";

const REVEAL_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";
const REVEAL_DURATION_MS = 420;

const revealElement = (el, delayMs = 0) => {
  if (!el) return;
  el.style.transition = `opacity ${REVEAL_DURATION_MS}ms ${REVEAL_EASING} ${delayMs}ms, transform ${REVEAL_DURATION_MS}ms ${REVEAL_EASING} ${delayMs}ms`;
  el.style.opacity = "1";
  el.style.transform = "translate3d(0, 0, 0)";

  window.setTimeout(() => {
    el.style.willChange = "";
    el.style.transition = "";
    el.style.transform = "";
    el.style.opacity = "";
  }, REVEAL_DURATION_MS + delayMs + 60);
};

// Smoothly reveal below-the-fold items once using IntersectionObserver (no GSAP mid-scroll jitter).
export const useScrollAnimation = (rootRef = null, refreshKey = 0, prefix = "gsap") => {
  const lowMotion = useLowMotionDevice();
  const seenNodesRef = useRef(new WeakSet());
  const observerRef = useRef(null);

  useEffect(() => {
    return () => {
      observerRef.current?.disconnect?.();
      observerRef.current = null;
      seenNodesRef.current = new WeakSet();
    };
  }, [prefix]);

  useEffect(() => {
    if (lowMotion || typeof window === "undefined" || typeof IntersectionObserver === "undefined") {
      return undefined;
    }

    const root = rootRef?.current || document.querySelector("main") || document;
    const viewportThreshold = window.innerHeight * 0.98;

    if (!observerRef.current) {
      observerRef.current = new IntersectionObserver(
        (entries) => {
          const entering = entries
            .filter((entry) => entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight)
            .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);

          entering.forEach((entry, index) => {
            const target = entry.target;
            observerRef.current?.unobserve(target);
            const staggerMs = Math.min(index * 45, 180);
            requestAnimationFrame(() => revealElement(target, staggerMs));
          });
        },
        {
          root: null,
          rootMargin: "0px 0px -24px 0px",
          threshold: 0.02,
        }
      );
    }

    const cardSelector = `.${prefix}-card, .gsap-card`;
    const sectionSelector = `.${prefix}-section`;

    const cards = Array.from(root.querySelectorAll(cardSelector));
    const sections = Array.from(root.querySelectorAll(sectionSelector)).filter(
      (section) => !section.querySelector(cardSelector)
    );

    const candidates = [...cards, ...sections];

    for (const item of candidates) {
      if (seenNodesRef.current.has(item)) continue;
      seenNodesRef.current.add(item);

      const rect = item.getBoundingClientRect();
      // Never hide or animate elements already visible inside or above the initial viewport.
      if (rect.top >= viewportThreshold) {
        item.style.willChange = "opacity, transform";
        item.style.opacity = "0";
        item.style.transform = "translate3d(0, 12px, 0)";
        observerRef.current.observe(item);
      }
    }

    return undefined;
  }, [rootRef, refreshKey, prefix, lowMotion]);
};

export default useScrollAnimation;
