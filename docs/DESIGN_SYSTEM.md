# LENTA GROCERY AI — DESIGN SYSTEM & UI/UX SPECIFICATION

**Document:** `DESIGN_SYSTEM.md`  
**Status:** Proposed design baseline for Phase 03  
**Product:** Lenta Grocery AI  
**Reference direction:** Yandex Lavka, Yandex Eats, Yandex Market  
**Primary platform:** Responsive mobile-first web application / PWA  
**Primary language:** Russian  
**Visual identity:** Independent product identity inspired by the visual principles of modern Yandex services. Do not reproduce proprietary assets or copy existing screens pixel-for-pixel.

---

# 1. DESIGN VISION

## 1.1 Product identity

Lenta Grocery AI should feel like a modern, polished Russian consumer application.

Its interface should combine:

- The visual simplicity and friendliness of Yandex Lavka.
- The food-oriented presentation and product browsing patterns of Yandex Eats.
- The catalog, search, product-card, and price presentation patterns of Yandex Market.
- A dedicated financial dashboard for tracking actual grocery spending.
- A personalized recipe discovery experience.

The product must not look like a traditional supermarket website, an accounting dashboard, or a generic admin panel.

It should feel like a unified everyday assistant for food, groceries, and household spending.

## 1.2 Core design principles

1. **Clarity over decoration.** Every screen must communicate its primary purpose immediately.
2. **Content first.** Food photography, recipes, products, prices, and meaningful information should receive the user's attention.
3. **Friendly, not childish.** Rounded shapes, warm colors, and simple interactions without excessive cartoon styling.
4. **Consistent behavior.** Similar elements must look and behave consistently across the entire application.
5. **Financial transparency.** Actual spending, estimated prices, forecasts, and AI-generated suggestions must never be visually confused.
6. **Low cognitive load.** Avoid dense layouts, excessive borders, unnecessary labels, and too many simultaneous actions.
7. **Mobile-first.** All essential functionality must work comfortably on an iPhone-sized screen.

## 1.3 Reference proportions

Use the following proportions as a visual direction, not as a literal feature or component-copying requirement:

| Reference | Influence |
|---|---:|
| Yandex Lavka | 60% |
| Yandex Eats | 25% |
| Yandex Market | 15% |

Yandex Lavka is the primary reference for overall layout, navigation, spacing, surface treatment, and visual tone.

Yandex Eats is the reference for recipe and food presentation.

Yandex Market is the reference for product cards, catalog browsing, search, and price information.

Do not use Yandex logos, branded illustrations, proprietary icons, or screenshots as production assets.

---

# 2. COLOR SYSTEM

## 2.1 Overall color philosophy

The main visual accent is warm, vivid yellow.

Yellow should communicate important actions, selected states, and product identity. It must not dominate every screen.

The majority of the interface should use white, light neutral gray, and dark readable typography.

The result should be clean and bright, with yellow accents that make important elements easy to recognize.

## 2.2 Brand palette

| Token | HEX | Purpose |
|---|---|---|
| `brand-primary` | `#FFD400` | Primary brand accent |
| `brand-primary-hover` | `#F2C900` | Hover and pressed state |
| `brand-primary-soft` | `#FFF5C2` | Soft highlighted areas |
| `brand-primary-light` | `#FFFAE5` | Subtle brand background |
| `brand-on-primary` | `#242424` | Text and icons on yellow |

Yellow buttons should generally use dark text, not white text.

Avoid placing large amounts of small white text on yellow backgrounds.

## 2.3 Neutral palette

| Token | HEX | Purpose |
|---|---|---|
| `background` | `#F5F5F5` | Main application background |
| `surface` | `#FFFFFF` | Cards, sheets, navigation |
| `surface-secondary` | `#F0F1F2` | Secondary blocks and input backgrounds |
| `surface-tertiary` | `#E9EAEC` | Skeletons, disabled backgrounds |
| `text-primary` | `#242424` | Primary text |
| `text-secondary` | `#777B84` | Secondary information |
| `text-muted` | `#A1A4AA` | Timestamps, placeholders |
| `border` | `#E7E8EA` | Subtle borders |
| `divider` | `#ECEDEF` | Separators |
| `icon-primary` | `#292929` | Main icons |
| `icon-secondary` | `#858990` | Secondary icons |

The main background should be a very light gray rather than pure white. White cards should stand out gently against it.

Do not create strong outlines around every card.

## 2.4 Semantic colors

| Token | HEX | Meaning |
|---|---|---|
| `success` | `#269A62` | Confirmed, synced, completed |
| `success-soft` | `#E8F6EE` | Success background |
| `warning` | `#D98B18` | Attention required |
| `warning-soft` | `#FFF3DC` | Warning background |
| `danger` | `#D94343` | Errors, failed synchronization |
| `danger-soft` | `#FCEAEA` | Error background |
| `info` | `#3976D3` | Informational messages |
| `info-soft` | `#EAF1FC` | Informational background |

Semantic colors must be used consistently.

Do not use green merely as a decoration. It should represent a meaningful success or positive status.

## 2.5 Color usage rules

- Yellow: primary actions, selected navigation, key highlights.
- White: cards, dialogs, dropdowns, modal surfaces.
- Light gray: application background, secondary containers.
- Dark gray: headings, prices, main content.
- Muted gray: secondary explanations and metadata.
- Green: successful synchronization, completed actions, confirmed status.
- Red: actual errors, failed operations, critical warnings.
- Orange: attention and non-critical warnings.

Do not use multiple bright accent colors on the same small component.

Avoid gradients as a default design treatment.

Avoid excessive shadows and colored card backgrounds.

## 2.6 CSS design tokens

Implement the palette using centralized variables.

Example:

```css
:root {
  --color-brand: #FFD400;
  --color-brand-hover: #F2C900;
  --color-brand-soft: #FFF5C2;
  --color-brand-on: #242424;

  --color-background: #F5F5F5;
  --color-surface: #FFFFFF;
  --color-surface-secondary: #F0F1F2;
  --color-surface-tertiary: #E9EAEC;

  --color-text-primary: #242424;
  --color-text-secondary: #777B84;
  --color-text-muted: #A1A4AA;

  --color-border: #E7E8EA;
  --color-divider: #ECEDEF;

  --color-success: #269A62;
  --color-warning: #D98B18;
  --color-danger: #D94343;
  --color-info: #3976D3;
}
```

Components must use tokens rather than scattered hardcoded colors.

---

# 3. SHAPE LANGUAGE AND GEOMETRY

## 3.1 General shape philosophy

The interface should use soft, approachable geometry.

Prefer rounded rectangles, smooth surfaces, pill-shaped filters, and spacious cards.

Avoid sharp, angular, aggressive, or overly technical visual language.

The application should feel contemporary and comfortable on a mobile device.

## 3.2 Border-radius scale

| Token | Value | Usage |
|---|---:|---|
| `radius-xs` | 6px | Small labels and compact tags |
| `radius-sm` | 10px | Inputs and compact controls |
| `radius-md` | 14px | Small cards and buttons |
| `radius-lg` | 18px | Standard cards |
| `radius-xl` | 22px | Large content cards |
| `radius-2xl` | 26px | Hero cards and large promotional blocks |
| `radius-pill` | 999px | Chips and pill buttons |

Use 18px as the default card radius.

Use pill shapes for category filters, small selectable options, and compact status controls.

Do not round every element indiscriminately. Shape should communicate hierarchy.

## 3.3 Buttons

Primary buttons:

- Height: 48–52px.
- Background: brand yellow.
- Text: dark.
- Weight: semibold.
- Radius: 14–18px.
- Full-width on mobile when they are the primary action.

Secondary buttons:

- White or light gray background.
- Dark text.
- Subtle border where needed.
- Same height as primary buttons.

Tertiary actions:

- Text-only or icon-plus-text.
- No unnecessary background.

Destructive actions:

- Use a red semantic treatment.
- Require clear wording.
- Do not use bright red for ordinary removal or navigation actions unless the consequence is genuinely destructive.

## 3.4 Cards

Standard cards:

- White background.
- 18px radius.
- Minimal or no visible border.
- Very subtle shadow only when elevation is useful.
- Internal padding: 16–20px.

Image cards:

- Image should occupy a meaningful portion of the card.
- Use consistent image ratios within a collection.
- Apply rounded corners.
- Text must remain readable and must not overlap the image unnecessarily.

Do not place every section inside its own card. Use whitespace and typography to separate content where possible.

## 3.5 Shadows

Prefer subtle elevation.

Example shadow tokens:

```css
--shadow-card: 0 2px 12px rgba(0, 0, 0, 0.045);
--shadow-popover: 0 8px 28px rgba(0, 0, 0, 0.10);
--shadow-modal: 0 12px 40px rgba(0, 0, 0, 0.14);
```

Avoid strong black shadows, neumorphism, and floating elements everywhere.

---

# 4. TYPOGRAPHY

## 4.1 Typeface

Preferred typography:

1. Inter, if included and licensed appropriately.
2. A clean system sans-serif fallback.

Use a Russian-language-compatible font stack.

Do not depend on proprietary Yandex fonts or external font services that could introduce unavailable or paid dependencies.

Example:

```css
font-family:
  Inter,
  -apple-system,
  BlinkMacSystemFont,
  "Segoe UI",
  Arial,
  sans-serif;
```

## 4.2 Typography scale

| Token | Size | Weight | Usage |
|---|---:|---:|---|
| `display` | 32px | 700 | Major page headings |
| `h1` | 28px | 700 | Page titles |
| `h2` | 22px | 650–700 | Main section titles |
| `h3` | 18px | 600 | Card and component titles |
| `body-lg` | 16px | 400–500 | Main content |
| `body` | 14px | 400–500 | Standard interface text |
| `body-sm` | 13px | 400 | Secondary information |
| `caption` | 12px | 400 | Metadata and timestamps |
| `micro` | 11px | 500 | Compact labels only |

Use a clear hierarchy.

Avoid excessive font-size variation.

## 4.3 Prices

Prices are important information and should be visually prominent.

- Use semibold or bold weight.
- Use consistent formatting with the ruble sign.
- Do not use overly large prices in every product row.
- Align prices consistently.
- Distinguish total prices from unit prices.

Examples:

- `249 ₽`
- `1 490 ₽`
- `≈ 320 ₽ за порцию`

The approximation sign must be used when the amount is an estimate.

---

# 5. SPACING AND LAYOUT

## 5.1 Spacing system

Use an 8px-based spacing system.

| Token | Value |
|---|---:|
| `space-1` | 4px |
| `space-2` | 8px |
| `space-3` | 12px |
| `space-4` | 16px |
| `space-5` | 20px |
| `space-6` | 24px |
| `space-8` | 32px |
| `space-10` | 40px |
| `space-12` | 48px |
| `space-16` | 64px |

Use 16px as the standard mobile horizontal page padding.

Use 20–24px spacing between major content sections.

## 5.2 Mobile layout

Primary target viewport:

- Width: 360–430px.
- Design reference: 390px wide iPhone.
- Support smaller phones without horizontal overflow.

Mobile must be treated as the primary experience.

The interface must account for safe-area insets, particularly around the bottom navigation and fixed action areas.

## 5.3 Tablet layout

For widths around 768–1024px:

- Use wider content areas.
- Allow suitable two-column layouts.
- Keep cards readable.
- Avoid stretching narrow content across the entire screen.

## 5.4 Desktop layout

For larger screens:

- Maximum content width: approximately 1200–1280px.
- Center the main content.
- Use a left sidebar or desktop navigation where appropriate.
- Use multi-column layouts for recipes, products, and analytics.
- Avoid making mobile-sized cards excessively wide.

Desktop must feel like the same product, not a separate admin system.

---

# 6. NAVIGATION SYSTEM

## 6.1 Main navigation

Use a persistent bottom navigation bar on mobile.

Five primary destinations:

1. Главная
2. Рецепты
3. План
4. Корзина
5. Расходы

The navigation must remain consistent throughout the application.

Suggested icons:

| Destination | Icon concept |
|---|---|
| Главная | Home |
| Рецепты | Cooking pot / Chef hat |
| План | Calendar |
| Корзина | Shopping basket |
| Расходы | Chart / Wallet |

Use a consistent outline icon family such as Lucide.

Do not mix different icon styles.

## 6.2 Selected state

Selected tab:

- Dark icon and label.
- Yellow indicator, background, or another restrained brand highlight.
- Clearly distinguishable from inactive tabs.

Inactive tab:

- Muted gray icon and label.

Do not use a huge yellow rectangle behind the entire navigation bar.

## 6.3 Desktop navigation

On desktop, use a compact left sidebar or top navigation system.

Keep the same destinations and naming as mobile.

Avoid creating a different information architecture for desktop.

## 6.4 Secondary navigation

Receipt history, settings, profile, and detailed account management should be accessible from their logical parent sections or the profile area.

Do not overcrowd the primary navigation with secondary destinations.

---

# 7. APP-WIDE COMPONENT SYSTEM

Create reusable components rather than implementing each screen independently.

Required components include:

- AppHeader
- BottomNavigation
- DesktopSidebar
- SearchBar
- CategoryChip
- SectionHeader
- PrimaryButton
- SecondaryButton
- IconButton
- RecipeCard
- ProductCard
- ReceiptCard
- BudgetSummaryCard
- PriceLabel
- StatusBadge
- EmptyState
- ErrorState
- LoadingSkeleton
- ConfirmationDialog
- BottomSheet
- QuantityStepper
- FilterBar
- IngredientRow
- ShoppingListGroup
- ChartCard
- SyncStatusIndicator

All components must use shared design tokens.

Component states should be defined consistently.

Do not create visually similar but independently styled components for the same purpose.

---

# 8. SCREEN SPECIFICATIONS

## 8.1 HOME — Main dashboard

Purpose:

Give the user an immediate overview of food planning, grocery activity, and financial status.

The home page should feel like a personalized Yandex Lavka-style feed.

Recommended structure:

1. Compact header with product identity and profile access.
2. Personalized greeting.
3. Search field.
4. Quick category chips.
5. Main financial summary.
6. Personalized recipe recommendations.
7. Suggested meals based on available ingredients.
8. Recent purchase activity.
9. Planned basket summary.

The page should not feel like a rigid dashboard full of metrics.

Use sections with clear headings and enough whitespace.

The financial summary should be visible but not dominate the food discovery experience.

Example Russian headings:

- «Что приготовим сегодня?»
- «Подобрали для тебя»
- «Можно приготовить из того, что есть»
- «Твой бюджет»
- «Недавние покупки»
- «Твоя корзина»

Do not display fabricated spending data.

If a value is unavailable, show an appropriate empty or unavailable state rather than a made-up value.

## 8.2 RECIPES — Recipe discovery

Purpose:

Help the user discover recipes and teach the recommendation system about their preferences.

Visual direction:

Yandex Eats food discovery combined with a swipe-oriented recipe interaction.

Recipe cards should include:

- Large, appetizing food image.
- Recipe name.
- Preparation time.
- Number of portions.
- Difficulty where available.
- Estimated total cost or cost per portion where data is available.
- Indication of ingredients already available at home.
- Indication of ingredients that must be purchased.

Interaction:

- Like.
- Dislike.
- Save.
- Open recipe details.
- Rate after cooking.
- Add recipe to meal plan.

Swipe gestures may be supported, but must never be the only available interaction.

All major swipe actions must also have visible controls.

Recipe detail screen:

1. Large image.
2. Recipe title and metadata.
3. Portion selector.
4. Ingredient list.
5. Available-at-home markers.
6. Missing ingredients.
7. Cooking instructions.
8. Estimated ingredient cost.
9. Add missing ingredients to basket.
10. Save or rate recipe.

The interface should make the difference between available pantry ingredients and missing ingredients visually obvious.

## 8.3 MEAL PLAN — Weekly planning

Purpose:

Allow the user to plan meals and automatically combine required ingredients.

Visual structure:

- Week selector.
- Day selection.
- Meal sections: breakfast, lunch, dinner, optional snacks.
- Recipe cards within each day.
- Quick add/remove controls.
- Weekly grocery summary.

Each planned meal must be easy to edit.

The system should visually communicate:

- Planned meals.
- Missing ingredients.
- Ingredients already in stock.
- Changes to the shared shopping basket.

Important interaction:

When multiple recipes require the same ingredient, the application should combine the quantities.

Example:

Recipe A requires 300 g of chicken.

Recipe B requires 250 g of chicken.

The planned grocery requirement should be 550 g before considering available pantry stock and real package sizes.

The UI must show the combined shopping requirement instead of creating duplicate entries.

If the final package size differs from the exact recipe requirement, show the rounded purchase quantity transparently.

## 8.4 BASKET — Shopping basket

Purpose:

Create a reliable, practical shopping list based on recipes, pantry inventory, and available Lenta products.

Visual direction:

Yandex Market product presentation combined with Yandex Lavka category and shopping-list patterns.

Basket structure:

1. Header and store context.
2. Estimated total.
3. Search/add-product control.
4. Product groups.
5. Individual product rows.
6. Quantity and package controls.
7. Pantry and substitution information.
8. Final summary.

Each product row should support:

- Product image or appropriate placeholder.
- Product name.
- Package or weight information.
- Quantity.
- Price.
- Availability/stock information when verified.
- Remove action.
- Bought/not bought checkbox.

Product cards must remain compact.

Avoid oversized product photographs that make a basic shopping list unnecessarily long.

### Price information

Clearly distinguish:

- Current Lenta catalog price.
- Last observed receipt price.
- Actual price from a completed purchase.
- Estimated price.
- Unavailable price.

Never present a historical receipt price as a guaranteed current price.

Never invent a product price.

The basket total must be labelled as an estimate when based on catalog or historical values.

The actual expense must be reconciled against the completed receipt after purchase.

### Package rounding

When ingredient quantities are converted to real purchase packages, explain the selected package size.

Example:

Recipe requirement: 550 g.

Available package: 600 g.

Shopping quantity: 1 package (600 g).

Do not silently disguise rounding or quantity changes.

## 8.5 EXPENSES — Budget and analytics

Purpose:

Show how much the user actually spends on groceries and how planned purchases affect the monthly budget.

Visual direction:

A simple consumer finance dashboard, not an enterprise analytics console.

Suggested structure:

1. Monthly spending summary.
2. Budget progress.
3. Remaining amount.
4. Spending trend.
5. Category breakdown.
6. Recent receipts.
7. Planned basket impact.
8. Forecast.

Use a compact chart style.

Avoid excessive grid lines, legends, and decorative data visualization.

Use clear labels and direct explanations.

### Critical financial distinction

The interface must visually distinguish:

- Actual recorded spending.
- Planned shopping amount.
- Estimated future spending.
- Forecasted spending.
- Remaining budget.

These values are not interchangeable.

Actual spending must come from verified receipt data and deterministic calculations.

AI must not generate authoritative financial totals.

Example labels:

- «Потрачено»
- «Осталось»
- «Планируемая корзина»
- «Прогноз до конца месяца»
- «Последний чек»

When the forecast depends on incomplete data, display a clear qualification.

## 8.6 RECEIPTS — Purchase history and receipt details

Receipts should be accessible from the Expenses section.

Receipt list:

- Date.
- Store.
- Actual paid amount.
- Number of items where available.
- Synchronization or processing status.

Receipt detail:

- Store information.
- Purchase date.
- Total.
- Savings where available.
- Product lines.
- Quantities.
- Actual line amounts.

Use a clear chronological list.

Do not introduce excessive visual complexity into receipt details.

The distinction between receipt data and catalog data must remain explicit.

## 8.7 SETTINGS AND PROFILE

Keep settings functional and minimal.

Potential sections:

- Personal preferences.
- Selected Lenta store.
- Budget settings.
- Pantry inventory preferences.
- Recipe preference controls.
- Account synchronization status.
- Privacy and data management.

The interface must not expose authentication tokens, cookies, or technical secrets.

Any account disconnection or session-revocation action must have a clear confirmation step.

---

# 9. SPECIAL COMPONENT BEHAVIOR

## 9.1 Search

Search should feel fast and familiar.

Use:

- Rounded search field.
- Search icon.
- Clear placeholder.
- Recent search suggestions where useful.
- Results grouped by meaningful types where appropriate.

Search may include recipes, ingredients, and Lenta products.

Do not mix search result types without clear labels.

## 9.2 Category chips

Use pill-shaped chips with a light neutral background.

Selected chips may use brand yellow or a restrained yellow tint.

Keep labels short.

Allow horizontal scrolling on mobile.

## 9.3 Quantity stepper

Use compact minus/quantity/plus controls.

Large enough for touch interaction.

The minus control should not become an accidental destructive action.

Prevent invalid quantities.

## 9.4 Status badges

Use small, restrained semantic badges.

Examples:

- «Синхронизировано»
- «Нужно купить»
- «Есть дома»
- «Оценка»
- «Ошибка»

Avoid using badges everywhere.

## 9.5 Bottom sheets and dialogs

Use bottom sheets for lightweight mobile actions:

- Selecting a quantity.
- Choosing a substitution.
- Adjusting serving size.
- Selecting a store.

Use dialogs for decisions with meaningful consequences:

- Removing a planned item that affects several recipes.
- Disconnecting synchronization.
- Clearing user data.

Dialogs must explain the consequence in simple Russian.

---

# 10. IMAGERY AND ICONOGRAPHY

## 10.1 Food photography

Photography is an important part of the product identity.

Use:

- Realistic food photography.
- Natural-looking light.
- Appetizing colors.
- Clear subject separation.
- Consistent image quality.
- Appropriate crop and composition.

Avoid:

- Obviously artificial AI-looking food.
- Excessive saturation.
- Heavy filters.
- Inconsistent lighting.
- Collages inside standard recipe cards.
- Unnecessary text embedded in food images.

Use real catalog product imagery where available and permitted.

If an image is unavailable, use a consistent neutral placeholder.

Do not invent product packaging or brand labels.

## 10.2 Image ratios

Suggested defaults:

| Component | Aspect ratio |
|---|---|
| Large recipe card | 16:9 |
| Recipe discovery card | 4:3 or 5:4 |
| Product thumbnail | 1:1 |
| Recipe detail hero | 16:9 |
| Small promotional tile | 4:3 |

Maintain consistency within each collection.

## 10.3 Icons

Use one consistent outline icon family, preferably Lucide.

Default sizes:

- 16px for compact metadata.
- 20px for standard interface controls.
- 24px for primary navigation.
- 28px for prominent empty-state illustrations where needed.

Do not mix emoji with interface icons.

Emoji may appear in user-generated recipe names or content, but not as the primary navigation icon system.

---

# 11. INTERACTION AND MOTION

## 11.1 General behavior

Interactions must feel responsive, smooth, and deliberate.

Recommended duration:

- Button feedback: 100–150ms.
- Small state transitions: 150–200ms.
- Sheet/dialog transitions: 200–260ms.
- Card transitions: 180–250ms.

Use subtle easing.

Avoid excessive bouncing, spring animations, and decorative motion.

## 11.2 Feedback

Every important user action should have a visible response.

Examples:

- Recipe liked → visual confirmation.
- Product added → basket count updates.
- Quantity changed → amount recalculates.
- Receipt synced → synchronization status changes.
- Meal moved → plan updates.

Do not show a success state before the operation actually succeeds.

## 11.3 Accessibility

Support:

- Keyboard navigation.
- Visible focus states.
- Sufficient color contrast.
- Meaningful button labels.
- Screen-reader-friendly controls.
- Reduced-motion preferences.
- Touch targets of at least 44×44px where practical.

Color must never be the only way to communicate meaning.

---

# 12. DATA PRESENTATION AND TRUST

This section is a functional design requirement, not merely a visual preference.

The application displays financial and purchase-related information. Visual presentation must preserve the actual meaning and reliability of data.

## 12.1 Price source indicators

When necessary, show a small source label:

- «Цена каталога»
- «По последнему чеку»
- «Фактическая цена»
- «Оценка»
- «Цена неизвестна»

Do not overload every product card with technical metadata. Use detail views or secondary labels when appropriate.

## 12.2 Synchronization status

Make synchronization understandable without exposing technical internals.

Examples:

- «Обновлено сегодня»
- «Синхронизация выполняется»
- «Нужно войти в аккаунт»
- «Не удалось обновить чеки»

Do not claim synchronization succeeded when it failed.

## 12.3 Financial calculations

All monetary calculations must remain deterministic.

The UI displays values supplied by the backend and must not independently invent totals.

Use integer kopecks in financial data processing.

Format rubles only at the presentation layer.

## 12.4 AI-generated content

AI may suggest:

- Recipes.
- Substitutions.
- Meal plans.
- Personalized recommendations.

AI must not act as the authoritative source for:

- Current product prices.
- Actual receipt totals.
- Confirmed purchase history.
- Actual remaining budget.

Clearly distinguish suggestions from verified facts.

---

# 13. RESPONSIVE BEHAVIOR

## 13.1 Mobile

Mobile is the primary design target.

- One primary content column.
- Bottom tab navigation.
- Compact but readable cards.
- Large touch targets.
- Horizontal category chips where useful.
- Fixed bottom actions only when they materially improve the workflow.
- Respect safe areas.

## 13.2 Tablet

- Two-column layouts where useful.
- Wider recipe and product grids.
- Preserve clear reading order.
- Avoid simply enlarging mobile components.

## 13.3 Desktop

- Center the content.
- Use a maximum width around 1280px.
- Use a stable desktop navigation structure.
- Allow more columns in analytics and recipe discovery.
- Keep line lengths readable.
- Do not stretch every card to fill the screen.

All screen sizes must retain the same design language.

---

# 14. LOADING, EMPTY, ERROR, AND OFFLINE STATES

Every important screen must define its non-success states.

## 14.1 Loading

Use skeletons that resemble the actual content layout.

Do not display empty white pages during loading.

Avoid excessive full-screen spinners.

## 14.2 Empty states

Examples:

Recipes:

«Пока здесь пусто. Давай подберём что-нибудь вкусное.»

Basket:

«Корзина пока пустая. Добавь продукты или ингредиенты из рецептов.»

Meal plan:

«Здесь появятся блюда на неделю.»

Receipts:

«Пока нет загруженных покупок.»

Each empty state should have one clear next action.

## 14.3 Error states

Use clear Russian explanations.

Avoid exposing stack traces, API URLs, raw JSON, or infrastructure errors.

Offer retry only when retry is a valid action.

Do not endlessly retry failed synchronization.

## 14.4 Offline or stale information

If the application displays cached information, make its status clear.

Do not silently present stale catalog prices as current.

Show the last successful update when this is relevant.

---

# 15. BRAND IDENTITY

## 15.1 Product name

Use:

**Lenta Grocery AI**

The product should have its own identity rather than appearing to be an official Lenta or Yandex application.

## 15.2 Logo direction

A simple, recognizable symbol can be based on:

- A shopping basket.
- A grocery bag.
- A simplified food/recipe element.
- An abstract combination of shopping and intelligent planning.

Use a simple geometric form.

Do not copy the Lenta logo or Yandex logo.

Do not use the official Yandex yellow mark as the product logo.

## 15.3 Overall character

The brand should communicate:

- Convenience.
- Intelligence.
- Reliability.
- Everyday usefulness.
- Food discovery.
- Financial awareness.

Avoid a corporate banking aesthetic and avoid an overly playful children's-app aesthetic.

---

# 16. IMPLEMENTATION REQUIREMENTS

## 16.1 Centralized design tokens

Implement all colors, spacing, radii, typography, shadows, and component sizes through centralized design tokens.

Do not scatter style values across components.

## 16.2 Reusable components

Build the interface from reusable components.

A component used on several screens must retain the same visual behavior unless a documented variant is required.

Use explicit variants rather than duplicating components.

## 16.3 Component states

At minimum, define:

- Default.
- Hover where relevant.
- Pressed.
- Focused.
- Selected.
- Disabled.
- Loading.
- Error where relevant.

## 16.4 No decorative placeholders in production

Do not leave:

- Fake charts.
- Hardcoded fictional prices.
- Fake receipts.
- Invented purchase statistics.
- Non-functional buttons.
- Decorative navigation elements that do nothing.

When real backend data is not available during development, use explicitly identified mock data in development-only fixtures.

Never present mock values as actual user data.

## 16.5 Performance

The interface should remain responsive on ordinary mobile hardware.

Avoid unnecessary animation libraries and heavy visual dependencies.

Optimize images and use lazy loading where appropriate.

Avoid layout shifts caused by images without defined dimensions or aspect ratios.

---

# 17. DESIGN QUALITY ACCEPTANCE CRITERIA

The design is accepted only when all of the following are true:

### Visual consistency

- The entire application uses the same color system.
- Card geometry and spacing are consistent.
- Typography has a clear hierarchy.
- Icons belong to one coherent family.
- Navigation remains visually consistent.

### Product experience

- The home screen immediately communicates the product's value.
- Recipe discovery is visually engaging.
- Recipe details are easy to scan.
- Meal planning is understandable.
- Shopping lists remain compact and practical.
- Financial information is immediately understandable.
- Receipt history is easy to navigate.

### Mobile usability

- All core functionality works on a 360px viewport.
- No accidental horizontal scrolling.
- Buttons and controls are touch-friendly.
- Bottom navigation respects device safe areas.
- Fixed controls do not cover content.

### Data trust

- Actual prices and estimated prices are distinguishable.
- Actual expenses and forecasts are distinguishable.
- Missing values are not fabricated.
- Synchronization status is truthful.
- AI suggestions are not confused with verified facts.

### Technical consistency

- Centralized tokens are used.
- Shared components are reused.
- No inaccessible color combinations.
- Reduced-motion preferences are respected.
- Loading, empty, offline, and error states are defined.

---

# 18. DESIGN IMPLEMENTATION GUIDANCE

Before implementing the full UI:

1. Read this document completely.
2. Inspect the current Phase 03 scope and existing repository architecture.
3. Identify the required screens and components.
4. Create a small design foundation using the specified tokens.
5. Implement the main application shell and navigation.
6. Implement representative screens before duplicating patterns across the entire application.
7. Verify mobile and desktop behavior.
8. Compare all implemented screens against this specification.
9. Record any intentional deviations in the project documentation.

Do not silently change the visual direction.

Do not introduce an unrelated design system or generic dashboard template.

Do not prioritize visual effects over usability and correctness.

If a technical or product requirement conflicts with this document, report the conflict and explain the proposed resolution before changing the design direction.

---

# FINAL DESIGN STATEMENT

**Lenta Grocery AI should look and feel like a modern Yandex-style consumer application: clean, bright, friendly, rounded, content-driven, and highly usable.**

The main visual language comes from Yandex Lavka.

Food presentation comes from Yandex Eats.

Catalog and shopping interactions take inspiration from Yandex Market.

The application retains its own identity, its own information architecture, and its own unique purpose: connecting real grocery purchases, recipes, meal planning, shopping, and household food spending into one coherent experience.