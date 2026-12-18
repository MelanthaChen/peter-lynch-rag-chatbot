import { useInView } from "../../hooks/useMotion";

/** Fades + slides its children in the first time they scroll into view. */
export default function Reveal({ as: Tag = "div", delay = 0, className = "", children }) {
  const [ref, inView] = useInView();
  return (
    <Tag ref={ref} className={`reveal ${inView ? "in-view" : ""} ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </Tag>
  );
}
