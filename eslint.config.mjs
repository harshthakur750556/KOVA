import { defineConfig } from "eslint/config";
import next from "eslint-config-next";
import firebaseSecurityRules from "@firebase/eslint-plugin-security-rules";

export default defineConfig([
  {
    ignores: ["dist/**/*", ".next/**/*", "node_modules/**/*", "public/sw.js", "electron/**/*"],
  },
  { extends: [...next] },
  { files: ["firestore.rules"], ...firebaseSecurityRules.configs["flat/recommended"] },
]);
