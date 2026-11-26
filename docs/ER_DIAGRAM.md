# DineFlow Entity Relationship Design

## 1. Entity Overview

| Entity | Purpose | MongoDB Collection |
|---|---|---|
| Admin | Authenticated restaurant administrator | `admins` |
| Restaurant | Restaurant profile and public information | `restaurants` |
| Category | Logical food grouping | `categories` |
| Food | Public menu item | `foods` |
| QRMenu | Public menu URL and QR metadata | `qrmenus` |

## 2. Entity Fields

### Admin

- `_id`: ObjectId, primary identifier.
- `name`: Administrator display name.
- `email`: Unique login identifier.
- `passwordHash`: bcrypt hash.
- `restaurantId`: ObjectId reference to Restaurant.
- `createdAt`, `updatedAt`.

### Restaurant

- `_id`: ObjectId, primary identifier.
- `name`, `logoUrl`, `address`, `phone`, `openingHours`, `description`.
- `menuSlug`: fixed public menu identifier, expected to be `menu`.
- `createdAt`, `updatedAt`.

### Category

- `_id`: ObjectId, primary identifier.
- `restaurantId`: ObjectId reference to Restaurant.
- `name`: unique within a restaurant.
- `displayOrder`.
- `createdAt`, `updatedAt`.

### Food

- `_id`: ObjectId, primary identifier.
- `restaurantId`: ObjectId reference to Restaurant.
- `categoryId`: ObjectId reference to Category.
- `name`, `description`, `price`, `imageUrl`, `imagePublicId`, `isAvailable`.
- `createdAt`, `updatedAt`.

### QRMenu

- `_id`: ObjectId, primary identifier.
- `restaurantId`: ObjectId reference to Restaurant.
- `menuUrl`: full URL ending in `/menu`.
- `qrImageUrl`: downloadable/generated image URL.
- `createdAt`, `updatedAt`.

## 3. Relationships

- One Restaurant has one or many Categories.
- One Restaurant has one or many Foods.
- One Category has zero or many Foods.
- One Restaurant has one or many QRMenu records, with only the current record normally used.
- One Restaurant has one or many Admin records, although the first version is designed for a single administrator.

Cardinality:

```text
Restaurant 1 ---- 0..* Category
Restaurant 1 ---- 0..* Food
Category   1 ---- 0..* Food
Restaurant 1 ---- 0..* QRMenu
Restaurant 1 ---- 0..* Admin
```

## 4. Mermaid ER Diagram

```mermaid
erDiagram
    ADMIN {
        ObjectId _id PK
        string name
        string email UK
        string passwordHash
        ObjectId restaurantId FK
        date createdAt
        date updatedAt
    }

    RESTAURANT {
        ObjectId _id PK
        string name
        string logoUrl
        string address
        string phone
        string openingHours
        string description
        string menuSlug
        date createdAt
        date updatedAt
    }

    CATEGORY {
        ObjectId _id PK
        ObjectId restaurantId FK
        string name
        number displayOrder
        date createdAt
        date updatedAt
    }

    FOOD {
        ObjectId _id PK
        ObjectId restaurantId FK
        ObjectId categoryId FK
        string name
        string description
        number price
        string imageUrl
        string imagePublicId
        boolean isAvailable
        date createdAt
        date updatedAt
    }

    QRMENU {
        ObjectId _id PK
        ObjectId restaurantId FK
        string menuUrl
        string qrImageUrl
        date createdAt
        date updatedAt
    }

    RESTAURANT ||--o{ ADMIN : manages
    RESTAURANT ||--o{ CATEGORY : owns
    RESTAURANT ||--o{ FOOD : owns
    RESTAURANT ||--o{ QRMENU : has
    CATEGORY ||--o{ FOOD : contains
```

## 5. MongoDB and ObjectId References

MongoDB stores the related identifiers as ObjectIds rather than joining collections automatically. For example, a Food references both `restaurantId` and `categoryId`.

Mongoose can populate a category or restaurant in read operations, but application code must still verify:

- Referenced records exist.
- The referenced category belongs to the same restaurant.
- The administrator belongs to the same restaurant.
- A category is not deleted while it is still used by foods.
