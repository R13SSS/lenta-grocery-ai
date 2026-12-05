# Nutrition data import notes

The nutrient composition layer intentionally stores **no hand-entered nutrient values**. Populate it with source records exported from a trusted source and retain provenance for each record.

## USDA FoodData Central

- Home: https://fdc.nal.usda.gov/
- Download datasets: https://fdc.nal.usda.gov/download-datasets/
- Data documentation: https://fdc.nal.usda.gov/data-documentation/
- Foundation Foods documentation: https://fdc.nal.usda.gov/Foundation_Foods_Documentation/

USDA FoodData Central offers Foundation Foods, SR Legacy, FNDDS and other data types; downloadable CSV/JSON datasets are available. USDA states the data are public domain/CC0. For ingredient matching, choose the exact food, source ID, and state (raw/cooked/dry/prepared) rather than assuming records are interchangeable.

The Foundation Foods reference uses values on a 100 g edible-portion basis. Recipe calculations scale nutrient amount by ingredient grams/100, then divide by servings. Missing nutrient measurements are not interpreted as zero.

## Import process

1. Download a USDA dataset or obtain individual records through FoodData Central.
2. Select the food record and document the exact food ID, data type, source retrieval date, and food state.
3. Map source nutrient IDs to the project’s supported nutrient codes using the dataset’s documentation. Mapping is explicit per import; no nutrient ID meanings are guessed by the app.
4. Use `importFdcFood()` to normalize units and attach provenance.
5. Review the record and add it to the application dataset. Do not include test fixture values as production data.

## Important limits

- Nutrient composition varies with cultivar, brand, moisture, edible portion, cooking method, and source dataset.
- A per-100 g record for a dry ingredient must not be used for cooked weights; state mismatches require a different record or review.
- Coverage and missing values are surfaced. This is not a medical assessment, nutrient target, or deficiency diagnosis.


## User-facing disclosure for nutrient estimates

All nutrient values calculated from this dataset or recipe ingredient weights must be displayed as estimates, not exact product or meal facts. Put a short label directly beside the values (for example, **«Ориентировочные значения»** or **«Расчётное содержание нутриентов»**) and provide this fuller explanation in the recipe/nutrition details:

> Показатели рассчитаны по справочным данным ингредиентов и указанным порциям. Фактический состав может отличаться в зависимости от продукта, бренда, рецептуры, количества, обработки и приготовления. Значения не являются лабораторным анализом и не предназначены для медицинской диагностики или назначения.

Keep source provenance and data coverage visible where possible. If ingredient or nutrient data is missing, show the estimate as incomplete and do not silently substitute zero. Even data from an authoritative database such as USDA does not verify the exact composition of a specific packaged product or prepared meal. This disclosure reduces misrepresentation risk but is not a legal guarantee; review the final copy and UI against applicable rules before public launch.
