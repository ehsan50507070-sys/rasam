/**
 * Paper-craft friendly Iranian Hoopoe (هدهد / Hudhud) SVG mascot for Child mode (4–9).
 * Strictly lightweight inline SVG — zero external assets, CSP-safe, legible on both
 * Light ("Tile & Paper") and Dark ("Lapis Night" / "Deep Emerald") surfaces.
 */
export interface ChildMascotSvgProps {
  variant?: 'empty' | 'greeting';
  className?: string;
}

export default function ChildMascotSvg({
  variant = 'empty',
  className = 'w-24 h-24',
}: ChildMascotSvgProps) {
  return (
    <svg
      viewBox="0 0 140 140"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Soft luminous circular paper backdrop */}
      <circle cx="70" cy="72" r="56" fill="#0E7490" fillOpacity="0.12" />
      <circle
        cx="70"
        cy="72"
        r="50"
        stroke="#F59E0B"
        strokeOpacity="0.35"
        strokeWidth="2"
        strokeDasharray="6 6"
      />

      {/* Twinkling paper-craft stars */}
      <path
        d="M24 34L26.5 39.5L32 42L26.5 44.5L24 50L21.5 44.5L16 42L21.5 39.5L24 34Z"
        fill="#F59E0B"
      />
      <path
        d="M116 30L117.8 34.2L122 36L117.8 37.8L116 42L114.2 37.8L110 36L114.2 34.2L116 30Z"
        fill="#22B8CF"
      />
      {variant === 'empty' && (
        <circle cx="114" cy="94" r="3.5" fill="#F59E0B" fillOpacity="0.7" />
      )}

      {/* Soft little paper cloud / branch perch */}
      {variant === 'empty' ? (
        <g>
          {/* Open storybook perch */}
          <path
            d="M32 108C45 102 58 102 70 109C82 102 95 102 108 108L104 120C92 115 80 115 70 121C60 115 48 115 36 120L32 108Z"
            fill="#FFFDF7"
            stroke="#0E7490"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M70 109V121" stroke="#0E7490" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M43 111.5C50 109.5 57 109.8 63 112" stroke="#C86D2D" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.75" />
          <path d="M97 111.5C90 109.5 83 109.8 77 112" stroke="#C86D2D" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.75" />
        </g>
      ) : (
        <path
          d="M36 112C48 105 92 105 104 112"
          stroke="#C86D2D"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      )}

      {/* Hoopoe Tail Feathers (classic black-and-cream striped turquoise accent) */}
      <path
        d="M84 86L112 96L106 105L78 96Z"
        fill="#0E7490"
      />
      <path
        d="M93 90L106 94.5L103 99.5L90 95Z"
        fill="#FFFDF7"
      />

      {/* Hoopoe Crown Crest (paper-craft fan of 4 terracotta feathers with dark tips) */}
      <g>
        <path d="M58 42L48 22C52 19 57 20 60 25L64 41Z" fill="#C86D2D" />
        <path d="M50.5 22.8C53 20.8 56.2 21.4 58.2 24.4L55.2 27.6L49.5 25.2Z" fill="#182B49" />

        <path d="M63 40L61 17C66 15.5 71 18 72 23.5L70 40Z" fill="#E0864B" />
        <path d="M61.6 18.2C65 16.8 68.8 18.2 70.3 21.8L66.8 24.2L61.4 21.4Z" fill="#182B49" />

        <path d="M70 41L75 21C80 21 84 25 83 30.5L76 44Z" fill="#C86D2D" />
        <path d="M75.5 22C79 22 82.2 24.8 82.2 28.4L78.4 29.4L74.4 25.2Z" fill="#182B49" />

        <path d="M75 45L86 31C90 33 92 38 89 42.5L79 50Z" fill="#F59E0B" />
        <path d="M85.5 32.5C88.5 34 90.2 37.2 88.8 40.4L85.4 39.8L83.4 35.4Z" fill="#182B49" />
      </g>

      {/* Main Round Paper-Craft Body */}
      <ellipse cx="69" cy="76" rx="27" ry="26" fill="#E0864B" />
      {/* Warm cream chest */}
      <ellipse cx="63" cy="80" rx="17" ry="18" fill="#FEF3D6" />

      {/* Friendly Head */}
      <circle cx="65" cy="54" r="18" fill="#E0864B" />
      <ellipse cx="62" cy="58" rx="12" ry="11" fill="#FEF3D6" fillOpacity="0.65" />

      {/* Layered Wing (Turquoise & Sunny Yellow paper-craft feathers) */}
      <path
        d="M68 65C82 62 96 70 97 82C98 92 88 97 76 95C66 93 62 84 64 74C65 69 66 66 68 65Z"
        fill="#0E7490"
      />
      <path
        d="M72 72C82 70 91 75 92 83C84 85 75 84 70 80C69 76 70 73 72 72Z"
        fill="#22B8CF"
      />
      <path
        d="M74 84C81 84 87 86 90 90C83 93 76 92 71 89Z"
        fill="#FCD34D"
      />

      {/* Curved Gentle Hoopoe Beak */}
      <path
        d="M49 53C41 53.5 34 57 30 61C36 60 43 59 50 58.5Z"
        fill="#F59E0B"
        stroke="#B45309"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />

      {/* Expressive Cheerful Eye + Rosy Cheek */}
      <circle cx="57.5" cy="51.5" r="4.2" fill="#182B49" />
      <circle cx="56.2" cy="50.1" r="1.6" fill="#FFFFFF" />
      <circle cx="59.2" cy="52.8" r="0.7" fill="#FFFFFF" />
      <ellipse cx="61.5" cy="59.5" rx="4" ry="2.5" fill="#F472B6" fillOpacity="0.45" />

      {/* Little feet resting on perch */}
      <path
        d="M61 100V107M61 107L56 109M61 107L65 109M74 100V107M74 107L70 109M74 107L79 109"
        stroke="#B45309"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
