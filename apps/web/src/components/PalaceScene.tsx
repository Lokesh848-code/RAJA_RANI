import { PalaceAmbience } from "@/components/PalaceAmbience";

/**
 * Full-screen palace artwork used behind the home, login and sign-up screens:
 * the artwork (drifting slowly), a glow pinned to the throne, the ambient
 * motion layer, and soft edge shading. `dim` darkens it while a form is open.
 */
export function PalaceScene({ dim = false }: { dim?: boolean }) {
  return (
    <>
      {/* The stage keeps the image's own shape, so the throne glow stays
          pinned to the throne while the scene drifts. */}
      <div className="fixed inset-0 -z-20 pointer-events-none select-none overflow-hidden">
        <div className="palace-stage palace-drift">
          <picture>
            <source media="(orientation: portrait)" srcSet="/images/login-bg-mobile.webp" />
            <img
              src="/images/login-bg-desktop.webp"
              alt="Raja Rani royal court"
              className="block w-full h-full"
            />
          </picture>
          <div className="palace-throne-glow" aria-hidden="true" />
        </div>
      </div>
      <PalaceAmbience />
      <div
        className={`fixed inset-0 -z-10 pointer-events-none transition-colors duration-500 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(20,6,4,0.45)_100%)] ${
          dim ? "bg-black/30" : ""
        }`}
      />
    </>
  );
}
