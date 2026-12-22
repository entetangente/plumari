export const S = {
  en: {
    mode: "Mode", modes: { convert: "Convert", recipe: "Scale a recipe" }, qty: "Quantity",
    value: "Value", from: "From", to: "To", swap: "Swap units", result: "Result", all: "All units",
    equals: (v: string, u: string) => `${v} ${u}, in every unit below. Click one to pick it.`, badNumber: "Type a number, for example 1,5 or 1.5.",
    fuelNote: "Litres per 100 km go the other way than km per litre: less is better.", typeNote: "Based on the CSS pixel: 96 px per inch, 1 rem = 16 px.",
    servings: "Servings", servFrom: "Servings in the recipe", servTo: "Servings you want", half: "Half", metric: "Cups and pounds in grams",
    ingredients: "Ingredients", forServings: (n: number) => `For ${n} ${n === 1 ? "serving" : "servings"}`, as: (x: string) => `as ${x}`,
    exportRecipe: "Recipe (.txt)",
    recipeNote: "Cups become grams with the typical weight of each ingredient (flour, sugar, butter …). Spoons and pinches stay spoons and pinches.",
  },
  de: {
    mode: "Modus", modes: { convert: "Umrechnen", recipe: "Rezept umrechnen" }, qty: "Größe",
    value: "Wert", from: "Von", to: "Nach", swap: "Einheiten tauschen", result: "Ergebnis", all: "Alle Einheiten",
    equals: (v: string, u: string) => `${v} ${u}, unten in jeder Einheit. Klick eine an, um sie zu wählen.`, badNumber: "Gib eine Zahl ein, zum Beispiel 1,5.",
    fuelNote: "Liter pro 100 km verhalten sich umgekehrt zu km pro Liter: weniger ist besser.", typeNote: "Grundlage ist das CSS-Pixel: 96 px pro Zoll, 1 rem = 16 px.",
    servings: "Portionen", servFrom: "Portionen im Rezept", servTo: "Gewünschte Portionen", half: "Halb", metric: "Tassen und Pfund in Gramm",
    ingredients: "Zutaten", forServings: (n: number) => `Für ${n} ${n === 1 ? "Portion" : "Portionen"}`, as: (x: string) => `als ${x}`,
    exportRecipe: "Rezept (.txt)",
    recipeNote: "Tassen werden mit dem typischen Gewicht jeder Zutat zu Gramm (Mehl, Zucker, Butter …). Löffel und Prisen bleiben Löffel und Prisen.",
  },
};
