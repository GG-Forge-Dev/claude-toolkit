---
name: seo
description: Use al trabajar en el SEO o la presencia en buscadores de GG Forge o de un producto de GG Forge (Skalpos u otro), al lanzar la web de un producto nuevo, o al crear perfiles y fichas en directorios (Google Business, Clutch, Capterra, G2, Product Hunt…). Sigue la guía de la empresa en gg-forge-kit/docs/seo.md sin que el usuario tenga que pedir cada paso.
---

# SEO de GG Forge y de sus productos

La guía completa está en el repo público `GG-Forge-Dev/gg-forge-kit`, en [`docs/seo.md`](https://github.com/GG-Forge-Dev/gg-forge-kit/blob/main/docs/seo.md). **Léela entera antes de empezar**: es la fuente de verdad y esta skill solo dice cómo usarla.

- Si el repo está clonado al lado del proyecto, léela de ahí (tras `git pull`).
- Si no: `gh api repos/GG-Forge-Dev/gg-forge-kit/contents/docs/seo.md -H "Accept: application/vnd.github.raw"`.

## Qué caso es

| Caso | Qué seguir |
|---|---|
| La empresa (gg-forge.com, la marca «GG Forge») | Sección 3: la base ya está hecha; mantener y actualizar |
| Un producto de la empresa con su propia web | Sección 4, pasos 0 a 7, en orden, y la hoja de producto (sección 5) copiada en el repo del producto como `docs/seo.md` |

Las secciones 1 (reglas) y 2 (base técnica) valen para los dos.

## Cómo trabajar

- **Por iniciativa propia.** El usuario no quiere tener que pensar en el SEO ni pedir cada paso: cuando toques la web de la empresa o de un producto, revisa qué falta de la guía y hazlo, o propónlo en una línea si necesita al usuario.
- **Paso 0 primero.** En un producto nuevo, las decisiones del paso 0 (nombre, dominio, audiencia, búsquedas sin marca) se acuerdan con el usuario antes de construir páginas.
- **La hoja de producto es la memoria.** Antes de trabajar en el SEO de un producto, lee su `docs/seo.md`; al terminar, marca los pasos hechos y anota los perfiles creados. Si no existe, créala desde la plantilla de la sección 5.
- **Reglas que no se saltan:**
  - nada de pago sin preguntar;
  - no se inventan clientes, reseñas ni cifras;
  - ningún dato personal se publica sin el OK de su dueño;
  - el dueño de la cuenta pone las contraseñas, los códigos y los pagos.
- **Si algo de la guía cambia** (un directorio deja de ser gratis, se aprende algo nuevo), actualiza `gg-forge-kit/docs/seo.md` por PR. Así la próxima vez ya está.

## Al terminar

Una línea: qué pasos de la guía quedaron hechos, cuáles esperan al usuario (y qué tiene que hacer él) y si la hoja del producto quedó al día.
