import { useId, type SVGProps } from "react";

const LINKS = (
  <>
    <rect x="5" y="70" width="26" height="11" rx="5.5" transform="rotate(24 18 75.5)" />
    <rect x="69" y="70" width="26" height="11" rx="5.5" transform="rotate(-24 82 75.5)" />
    <rect x="37" y="83" width="26" height="12" rx="6" />
    <path d="M29.5 82 38 87.5M70.5 82 62 87.5" />
  </>
);

/**
 * Lock card symbol: a solid padlock with a keyhole cut out, resting on a short
 * chain. The chain is cut out of the lock with a clear gap so the shapes never
 * blend together, even at small card-corner sizes.
 */
export function LockChainIcon(props: SVGProps<SVGSVGElement>) {
  const mask = useId().replace(/:/g, "") + "-lock-gap";
  return (
    <svg viewBox="0 0 100 100" fill="none" aria-hidden="true" {...props}>
      <defs>
        <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
          <rect width="100" height="100" fill="white" />
          <g stroke="black" strokeWidth="11" strokeLinecap="round" fill="black">{LINKS}</g>
        </mask>
      </defs>
      <g mask={`url(#${mask})`}>
        {/* Shackle */}
        <path d="M33.5 41V29a16.5 16.5 0 0 1 33 0v12" stroke="currentColor" strokeWidth="8.5" />
        {/* Body with the keyhole cut out */}
        <path fill="currentColor" fillRule="evenodd"
          d="M27 39h46a6 6 0 0 1 6 6v22.5L60 77H40L21 67.5V45a6 6 0 0 1 6-6ZM50 47a6 6 0 0 0-3.4 10.95L44.7 66.2a1.5 1.5 0 0 0 1.47 1.8h7.66a1.5 1.5 0 0 0 1.47-1.8l-1.9-8.25A6 6 0 0 0 50 47Z" />
      </g>
      <g stroke="currentColor" strokeWidth="4.6" strokeLinecap="round">{LINKS}</g>
    </svg>
  );
}
