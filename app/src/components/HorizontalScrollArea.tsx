import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

export default function HorizontalScrollArea({ label, children }: { label: string; children: ReactNode }) {
  const top = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const programmaticScrolls = useRef(new WeakMap<HTMLDivElement, number>());
  const [width, setWidth] = useState(0);
  const [overflow, setOverflow] = useState(false);

  useEffect(() => {
    const scroller = body.current;
    const content = scroller?.firstElementChild;
    if (!scroller || !content) return;
    const measure = () => {
      setWidth(scroller.scrollWidth);
      setOverflow(scroller.scrollWidth > scroller.clientWidth);
      if (top.current && top.current.scrollLeft !== scroller.scrollLeft) {
        top.current.scrollLeft = scroller.scrollLeft;
        programmaticScrolls.current.set(top.current, top.current.scrollLeft);
      }
    };
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    observer.observe(content);
    measure();
    return () => observer.disconnect();
  }, []);

  const sync = (source: HTMLDivElement, target: HTMLDivElement | null) => {
    const expectedPosition = programmaticScrolls.current.get(source);
    programmaticScrolls.current.delete(source);
    if (expectedPosition !== undefined && Math.abs(expectedPosition - source.scrollLeft) < 1) return;
    if (target && target.scrollLeft !== source.scrollLeft) {
      target.scrollLeft = source.scrollLeft;
      programmaticScrolls.current.set(target, target.scrollLeft);
    }
  };

  return <div className="min-w-0">
    <div ref={top} role="region" aria-label={`Scroll ${label} horizontally`} tabIndex={0} onScroll={event => sync(event.currentTarget, body.current)} className={`${overflow ? "block" : "hidden"} mb-2 h-5 overflow-x-auto overflow-y-hidden rounded bg-zinc-50 ring-1 ring-inset ring-zinc-200`}><div aria-hidden="true" style={{ width, height: 1 }} /></div>
    <div ref={body} role="region" aria-label={label} tabIndex={0} onScroll={event => sync(event.currentTarget, top.current)} className="overflow-x-auto pb-2">{children}</div>
  </div>;
}
