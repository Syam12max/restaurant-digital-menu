# DineFlow Use Cases

## 1. Actors

| Actor | Description |
|---|---|
| Customer | Views public restaurant information and menu without authentication. |
| Administrator | Authenticates and manages restaurant data, foods, categories, images, QR code, and analytics. |
| MongoDB | Stores application records. |
| Cloudinary | Stores production image assets when configured. |

## 2. Use Case List

| ID | Use Case | Actor |
|---|---|---|
| UC-001 | View public menu | Customer |
| UC-002 | Search menu | Customer |
| UC-003 | Filter by category | Customer |
| UC-004 | Log in | Administrator |
| UC-005 | Manage foods | Administrator |
| UC-006 | Manage categories | Administrator |
| UC-007 | Manage images | Administrator |
| UC-008 | Update restaurant settings | Administrator |
| UC-009 | Generate and download QR code | Administrator |
| UC-010 | View dashboard analytics | Administrator |
| UC-011 | Log out | Administrator |

## 3. Mermaid Use Case Representation

```mermaid
flowchart LR
    C((Customer))
    A((Administrator))

    C --> U1[View public menu]
    C --> U2[Search menu]
    C --> U3[Filter by category]

    A --> U4[Log in]
    A --> U5[Manage foods]
    A --> U6[Manage categories]
    A --> U7[Manage images]
    A --> U8[Update restaurant settings]
    A --> U9[Generate QR code]
    A --> U10[View analytics]
    A --> U11[Log out]

    U5 --> U7
    U5 --> U6
    U9 --> U1
```

## 4. UC-001: View Public Menu

- **Precondition:** Restaurant and menu records exist.
- **Main flow:** Customer scans QR or opens `/menu`; browser loads public restaurant data; system displays categories and available foods.
- **Alternative flow:** No foods exist, and the system shows an empty menu state.
- **Postcondition:** The customer sees current public menu information.

## 5. UC-002: Search Menu

- **Precondition:** Customer is viewing `/menu`.
- **Main flow:** Customer enters search text; the system filters visible foods by name or description.
- **Alternative flow:** No record matches and the system shows no-results feedback.
- **Postcondition:** Matching food cards remain visible.

## 6. UC-003: Filter by Category

- **Precondition:** Categories and foods exist.
- **Main flow:** Customer selects a category; the system filters visible foods.
- **Alternative flow:** Customer selects all categories, restoring the full available menu.
- **Postcondition:** The visible menu is category-filtered.

## 7. UC-004: Log In

- **Precondition:** An administrator was created through the setup script.
- **Main flow:** Administrator submits credentials; system verifies the bcrypt hash and returns JWT.
- **Alternative flow:** Credentials are invalid and an authentication error is returned.
- **Postcondition:** Valid sessions can access protected administrator routes.

## 8. UC-005: Manage Foods

- **Precondition:** Administrator is authenticated.
- **Main flow:** Administrator creates, views, edits, or deletes a food.
- **Alternative flow:** Validation fails or category data is invalid.
- **Postcondition:** Valid changes are persisted in MongoDB.

## 9. UC-006: Manage Categories

- **Precondition:** Administrator is authenticated.
- **Main flow:** Administrator creates, views, edits, or deletes categories.
- **Alternative flow:** The category contains foods and deletion is rejected or reassignment is required.
- **Postcondition:** Valid category changes are persisted.

## 10. UC-007: Manage Images

- **Precondition:** Administrator is authenticated and may be editing a food.
- **Main flow:** Administrator selects a valid image, previews it, uploads it, and saves the resulting URL.
- **Alternative flow:** Unsupported or oversized files are rejected.
- **Postcondition:** The food references the resulting image URL.

## 11. UC-008: Update Restaurant Settings

- **Precondition:** Administrator is authenticated.
- **Main flow:** Administrator updates restaurant fields and submits the form.
- **Alternative flow:** Invalid fields produce validation feedback.
- **Postcondition:** Restaurant settings are available to the public menu.

## 12. UC-009: Generate and Download QR Code

- **Precondition:** Public menu URL is configured.
- **Main flow:** Administrator opens QR management and generates a code.
- **Alternative flow:** Generation fails and an error is shown.
- **Postcondition:** Administrator can download a code that opens `/menu`.

## 13. UC-010: View Dashboard Analytics

- **Precondition:** Administrator is authenticated.
- **Main flow:** Dashboard requests analytics and renders total, availability, and category values.
- **Alternative flow:** No records exist and the dashboard shows zero values or empty states.
- **Postcondition:** Charts and cards reflect database values.

## 14. UC-011: Log Out

- **Precondition:** Administrator is logged in.
- **Main flow:** Administrator logs out and client authentication state is cleared.
- **Postcondition:** Protected routes and APIs are inaccessible without login.
