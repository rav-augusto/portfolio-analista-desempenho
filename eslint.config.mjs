import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  {
    rules: {
      // Prosa em pt-BR usa aspas no meio da frase ("futebol", "meio-campo").
      // As 568 ocorrencias do repo eram TODAS aspas intencionais de texto (564 `"`
      // + 4 `'`), nenhuma era JSX quebrado. O que de fato denuncia JSX quebrado e'
      // um `>` ou `}` solto no texto, e esses continuam dando erro.
      "react/no-unescaped-entities": ["error", { forbid: [">", "}"] }],
      // <img> e' proposital neste projeto: as fotos vem do Supabase Storage e
      // precisam de crossOrigin="anonymous" pra serem rasterizadas pelo
      // html2canvas na exportacao de imagem (ver CLAUDE.md). next/image nao
      // repassa esse atributo, entao trocar quebraria a exportacao.
      "@next/next/no-img-element": "off",
    },
  },
]);

export default eslintConfig;
