import { Heart, MapPin } from "lucide-react";
import Link from "next/link";
import { STORE_COVERAGE_NOTICE } from "@/domain/constants/store.constants";

export function StorefrontFooter() {
  return (
    <footer className="border-t border-[#E4E4E7] bg-[#18181B] text-[#FFFFFF]">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-2.5">
              <Heart className="h-5 w-5 fill-[#FF2E5B] text-[#FF2E5B]" />
              <span className="font-extrabold text-2xl font-semibold tracking-wide">
                Boutique Ámbar
              </span>
            </div>
            <p className="mt-4 max-w-xs text-xs leading-relaxed text-[#D4D4D8]">
              Moda femenina, joyería en chapa de oro, perfumes y accesorios
              seleccionados con estética editorial y calidez artesanal.
            </p>
          </div>

          <div>
            <h3 className="font-extrabold text-xl font-medium text-[#FF2E5B]">
              Cobertura y Entregas
            </h3>
            <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-[#D4D4D8]">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#FF2E5B]" />
              <span>
                {STORE_COVERAGE_NOTICE}. También puedes recoger sin costo en
                nuestro punto de venta.
              </span>
            </p>
          </div>

          <div className="flex flex-col md:items-end">
            <h3 className="font-extrabold text-xl font-medium text-[#FF2E5B]">
              Navegación
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-[#D4D4D8] md:text-right">
              <li>
                <a href="#campanas" className="hover:text-[#FF2E5B]">
                  Campañas de temporada
                </a>
              </li>
              <li>
                <a href="#colecciones" className="hover:text-[#FF2E5B]">
                  Colecciones
                </a>
              </li>
              <li>
                <a href="#catalogo" className="hover:text-[#FF2E5B]">
                  Catálogo completo
                </a>
              </li>
              <li>
                <Link href="/admin" className="hover:text-[#FF2E5B]">
                  Acceso administrativo
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 border-t border-white/10 pt-6 text-center text-[11px] tracking-wider text-[#71717A]">
          © {new Date().getFullYear()} Boutique Ámbar. Todos los derechos
          reservados.
        </div>
      </div>
    </footer>
  );
}
