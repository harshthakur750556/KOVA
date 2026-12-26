import { defineConfig } from "eslint/config";
import next from "eslint-config-next";
import firebaseSecurityRules from "@firebase/eslint-plugin-security-rules";

export default defineConfig([
  {
    ignores: ["dist/**/*", "dist-*/**/*", "out/**/*", "build/**/*", ".next/**/*", ".open-next/**/*", ".aistudio/**/*", "node_modules/**/*", "public/sw.js", "electron/**/*"],
  },
  { extends: [...next] },
  { files: ["firestore.rules"], ...firebaseSecurityRules.configs["flat/recommended"] },
]);
