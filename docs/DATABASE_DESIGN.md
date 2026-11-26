# DineFlow Database Design

## 1. Collection Names

| Collection | Model | Primary Purpose |
|---|---|---|
| `admins` | Admin | Authentication records |
| `restaurants` | Restaurant | Restaurant profile |
| `categories` | Category | Food categories |
| `foods` | Food | Menu items |
| `qrmenus` | QRMenu | QR/menu URL records |

## 2. Admin Collection

```javascript
{
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  restaurantId: { type: ObjectId, ref: 'Restaurant', required: true },
  authVersion: { type: Number, default: 0, select: false }
}
```

Rules:

- PasswordHash is produced by the setup script.
- Plain-text passwords are never stored.
- Email must be unique.
- Timestamps are enabled.

Example:

```json
{
  "_id": "66a100000000000000000001",
  "name": "Restaurant Administrator",
  "email": "admin@example.com",
  "passwordHash": "<bcrypt hash>",
  "restaurantId": "66a200000000000000000001"
}
```

## 3. Restaurant Collection

```javascript
{
  name: { type: String, required: true, trim: true },
  logoUrl: { type: String, default: '' },
  logoPublicId: { type: String, default: '' },
  address: { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true },
  openingHours: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  menuSlug: { type: String, required: true, default: 'menu', unique: true }
}
```

Example:

```json
{
  "_id": "66a200000000000000000001",
  "name": "The Garden Table",
  "logoUrl": "https://example.cloudinary.com/logo.png",
  "address": "12 Market Street",
  "phone": "+1 555 0100",
  "openingHours": "11:00 AM - 10:00 PM",
  "description": "Fresh local food in a relaxed setting.",
  "menuSlug": "menu"
}
```

## 4. Category Collection

```javascript
{
  restaurantId: { type: ObjectId, ref: 'Restaurant', required: true },
  name: { type: String, required: true, trim: true },
  displayOrder: { type: Number, default: 0, min: 0 }
}
```

Validation:

- Category name is required.
- Names are unique within the restaurant.
- A compound unique index is used for `restaurantId + name`.

Example:

```json
{
  "_id": "66a300000000000000000001",
  "restaurantId": "66a200000000000000000001",
  "name": "Main Course",
  "displayOrder": 2
}
```

## 5. Food Collection

```javascript
{
  restaurantId: { type: ObjectId, ref: 'Restaurant', required: true },
  categoryId: { type: ObjectId, ref: 'Category', required: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  price: { type: Number, required: true, min: 0 },
  imageUrl: { type: String, default: '' },
  imagePublicId: { type: String, default: '' },
  isAvailable: { type: Boolean, default: true }
}
```

Example:

```json
{
  "_id": "66a400000000000000000001",
  "restaurantId": "66a200000000000000000001",
  "categoryId": "66a300000000000000000001",
  "name": "Herb Grilled Chicken",
  "description": "Grilled chicken with seasonal vegetables.",
  "price": 18.5,
  "imageUrl": "https://example.cloudinary.com/chicken.png",
  "imagePublicId": "foods/chicken",
  "isAvailable": true
}
```

## 6. QRMenu Collection

```javascript
{
  restaurantId: { type: ObjectId, ref: 'Restaurant', required: true },
  menuUrl: { type: String, required: true, trim: true },
  qrImageUrl: { type: String, required: true }
}
```

Example:

```json
{
  "_id": "66a500000000000000000001",
  "restaurantId": "66a200000000000000000001",
  "menuUrl": "https://example.com/menu",
  "qrImageUrl": "data:image/png;base64,<generated PNG data>"
}
```

## 7. Indexes

| Collection | Index | Reason |
|---|---|---|
| admins | unique email | Prevent duplicate administrators |
| qrmenus | unique restaurantId | One current QR code per restaurant |
| restaurants | unique menuSlug | Single stable public route identifier |
| categories | unique restaurantId + name | Prevent duplicate category names |
| foods | restaurantId + categoryId | Fast category menu queries |
| foods | restaurantId + isAvailable | Availability filtering |
| qrmenus | restaurantId | Retrieve restaurant QR records |

## 8. Data Integrity Rules

- Every Category, Food, and QRMenu belongs to the Restaurant.
- Every Food category belongs to the same restaurant as the Food.
- Food creation and update reject unknown or mismatched category IDs.
- Category deletion checks for associated Foods.
- Image deletion removes the image asset only after the associated record is successfully updated or deleted.
- Administrator operations verify that the JWT user and target data belong to the configured restaurant.
- Administrator logout increments `authVersion`, invalidating JWTs signed with the previous version.
- Timestamps are updated automatically with Mongoose.

## 9. Implemented Schema Notes

- Implemented models: Admin, Restaurant, Category, Food, and QRMenu.
- Food `price` has a finite-number validator and a non-negative minimum.
- Category `displayOrder` must be a non-negative integer.
- Admin `authVersion` supports session revocation.
- Restaurant `logoPublicId` and Food `imagePublicId` identify storage assets for safe cleanup.
- QRMenu stores a generated PNG data URL in `qrImageUrl`; it is generated from `PUBLIC_MENU_URL` and never contains administration URLs.
- The automated integration suite uses an ephemeral `mongodb-memory-server` instance. No external development/production MongoDB connection was configured or verified.
