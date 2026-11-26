# DineFlow Requirements

## 1. Business Requirements

| ID | Requirement | Priority |
|---|---|---|
| BR-001 | Customers must be able to view a current restaurant menu. | Must Have |
| BR-002 | Administrators must be able to update menu content independently of developers. | Must Have |
| BR-003 | Menu changes must be available through the public website after saving. | Must Have |
| BR-004 | The restaurant must have a downloadable QR code. | Must Have |
| BR-005 | Administrators must see accurate menu analytics. | Should Have |

## 2. Functional Requirements

The functional requirements from the SRS are authoritative. High-priority groups include authentication, restaurant settings, category and food CRUD, public menu, image management, QR generation, and analytics.

## 3. Non-Functional Requirements

- Security: hashed passwords, JWT authentication, protected routes.
- Reliability: centralized API error handling.
- Responsiveness: mobile-first display across supported screen sizes.
- Maintainability: modular components and folder structure.
- Portability: environment-based configuration.
- Usability: clear forms, validation feedback, and status indicators.

## 4. User Requirements

- Customers shall not need to register or log in.
- Customers shall locate foods quickly using search and category filters.
- Administrators shall understand dashboard values and edit records clearly.
- Administrators shall receive understandable validation and API errors.

## 5. Technical Requirements

- React.js frontend with React Router.
- Express REST backend.
- MongoDB with Mongoose.
- Axios for frontend API calls.
- Recharts for chart rendering.
- Custom CSS only.
- bcryptjs and JWT authentication.
- Cloudinary production images and local development uploads.

## 6. MoSCoW Priorities

### Must Have

- Public `/menu`.
- Admin login and logout.
- Protected administration routes.
- Initial admin setup script.
- Food CRUD and availability.
- Category CRUD.
- Restaurant settings.
- Image upload.
- QR code generation and download.
- Database-backed analytics totals.

### Should Have

- Search and category filtering.
- Image preview and replacement.
- Menu growth chart.
- Category distribution chart.
- Consistent loading and empty states.

### Could Have

- Menu item sorting.
- Additional image metadata.
- Enhanced dashboard date filters.

### Won't Have in Version 1

- Payments.
- Orders.
- Delivery.
- Reservations.
- Public registration.
- Multi-restaurant accounts.
- AI features.

## 7. Requirement Dependencies

```mermaid
flowchart LR
    R[Restaurant Record] --> C[Categories]
    C --> F[Foods]
    F --> M[Public Menu]
    A[Admin Account] --> P[Protected APIs]
    P --> R
    P --> C
    P --> F
    F --> I[Images]
    R --> Q[QR Menu]
    F --> D[Analytics]
```
