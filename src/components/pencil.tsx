/** Words with a pencil mark, as an editor would do it. Short ones get a circle, long ones a line. */
export function Marked({ children, level = "fix" }: { children: string; level?: "fix" | "check" }) {
  return <mark className={`pencil ${level} ${children.length <= 14 ? "circled" : "underlined"}`}>{children}</mark>;
}

/** Our sign: a 2 in a red circle. */
export function Sign() {
  return (
    <svg className="sign" viewBox="0 0 40 40" aria-hidden="true">
      <path className="sign-two" d="M14.6 15.6c.3-3.400 2.700-5.400 5.900-5.400 3.300 0 5.700 2 5.700 5 0 2.500-1.300 4.200-4.700 7.300l-4 3.700v.2h9.100v3.100H14.300v-2.500l5.900-5.700c2.300-2.200 3-3.300 3-4.900 0-1.700-1.200-2.800-2.900-2.800-1.700 0-2.800 1.100-3 3z" />
      <path className="sign-ring" d="M9.500 9.200C14 3.600 25.600 2.600 31.800 9c6 6.300 5.200 17.800-1.600 23.200C23.600 37.400 11.800 37 6.800 30 2.200 23.400 3.800 12.400 11.600 7" />
    </svg>
  );
}
