// Logo de l'app dessiné en JSX, transformé en PNG par `ImageResponse` (next/og).
// Utilisé pour la favicon, l'icône iPhone, les icônes de la PWA et les notifications :
// pas besoin de fichiers image.
//
// Logo « L. » (design Papier) : un L en Fraunces italique, couleur papier sur fond encre,
// suivi d'un point orange. Le L est le contour exact de la lettre Fraunces (italique,
// taille optique 72, graisse 400), figé ici en chemin SVG : aucune police à charger.
import { ImageResponse } from "next/og";

const INK = "#15130f"; // fond encre (mode sombre « Encre »)
const PAPER = "#f1ebdf"; // lettre couleur papier
const ORANGE = "#f0773c"; // accent orange (version claire, lisible sur l'encre)

// Contour du « L » Fraunces italique (unités de la police : 2000 par em, axe y vers le haut).
export const L_PATH =
  "M640 0H32Q15 0 7.0 6.0Q-1 12 0 23Q1 34 9.5 40.5Q18 47 32 50L109 61Q135 66 149.5 82.0Q164 98 173 128Q187 176 207.5 250.5Q228 325 253.5 418.0Q279 511 306.5 612.5Q334 714 361.0 815.0Q388 916 412.0 1007.5Q436 1099 454.5 1171.5Q473 1244 483 1289Q487 1310 479.5 1322.0Q472 1334 455 1337L371 1352Q357 1355 350.5 1360.5Q344 1366 344 1376Q344 1387 353.5 1393.5Q363 1400 380 1400H836Q852 1400 859.0 1394.0Q866 1388 866 1379Q866 1368 857.5 1361.5Q849 1355 835 1351L746 1335Q726 1332 713.5 1319.0Q701 1306 693 1278Q679 1230 658.0 1154.5Q637 1079 612.0 986.5Q587 894 559.5 793.5Q532 693 505.5 593.0Q479 493 455.5 403.5Q432 314 414.0 243.5Q396 173 387 131Q377 84 395.5 65.0Q414 46 464 46H606Q682 46 739.5 76.5Q797 107 848.0 175.5Q899 244 956 357Q965 376 973.5 383.5Q982 391 993 391Q1005 391 1010.5 383.0Q1016 375 1015 360Q1011 276 987.5 205.5Q964 135 927.5 84.0Q891 33 847.5 5.0Q804 -23 758 -23Q739 -23 722.0 -17.0Q705 -11 686.0 -5.5Q667 0 640 0Z";

/**
 * `maskable` : icône Android (rognée en cercle) → dessin réduit, carré plein.
 * `square` : carré plein, dessin en grand (iPhone, qui arrondit lui-même les coins).
 */
export function renderBrandIcon(size: number, { maskable = false, square = false } = {}) {
  // Une icône « maskable » peut être rognée en cercle par Android : on réduit le dessin
  // autour du centre pour garder une marge de sécurité.
  const zoom = maskable ? 0.78 : 1;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: INK,
          // Coins arrondis seulement pour la favicon ; l'iPhone et Android arrondissent eux-mêmes.
          borderRadius: maskable || square ? 0 : size * 0.22,
        }}
      >
        <svg width={size} height={size} viewBox="0 0 100 100">
          <g transform={`translate(50 50) scale(${zoom}) translate(-50 -50)`}>
            {/* L : police 74 unités, ligne de base à y = 73, centré sur x = 44 */}
            <path d={L_PATH} fill={PAPER} transform="translate(24.3 73) scale(0.037 -0.037)" />
            {/* le point */}
            <circle cx="70" cy="69" r="6" fill={ORANGE} />
          </g>
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
