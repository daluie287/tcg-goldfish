// Load the bundled real card catalogs before every test file, mirroring the app
// (game pages render behind <CatalogGate>, which awaits the same loaders).
import { loadFWCatalog } from "@/games/fusion-world/catalog";
import { loadOPCatalog } from "@/games/one-piece/catalog";

await Promise.all([loadFWCatalog(), loadOPCatalog()]);
