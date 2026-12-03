import type { IconeEngagement } from "@/lib/pageSignature";

const TRACES: Record<IconeEngagement, string> = {
  coeur: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z",
  feuille: "M5 19c0-8 5-14 14-14 0 9-6 14-14 14Zm0 0 7-7",
  etoile: "m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7L12 3Z",
  main: "M8 13V6.5a1.5 1.5 0 0 1 3 0V12m0-6.5V5a1.5 1.5 0 0 1 3 0v7m0-5.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7l-2.2-3.5a1.4 1.4 0 0 1 2.3-1.6L8 14",
  goutte: "M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11Z",
  horloge: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v4l3 2",
};

export function IconeEngagementSvg({ icone, taille = 22 }: { icone: IconeEngagement; taille?: number }) {
  return (
    <svg aria-hidden="true" width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d={TRACES[icone]} />
    </svg>
  );
}
