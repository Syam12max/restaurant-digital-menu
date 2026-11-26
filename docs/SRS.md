# Software Requirements Specification

## 1. Introduction

This Software Requirements Specification describes Version 1 of DineFlow, a single-restaurant digital menu and management system.

## 2. Purpose

This document defines functional behavior, quality requirements, constraints, dependencies, and acceptance criteria. It provides a shared baseline for design, implementation, testing, and deployment.

## 3. Scope

DineFlow consists of a public React customer interface and a protected React administration interface backed by an Express REST API and MongoDB.

## 4. Overall System Description

The customer frontend calls public menu APIs. The administrator frontend authenticates with the API, which sets an HttpOnly session cookie. Unsafe requests also carry a CSRF token. The backend validates input, applies authorization, accesses MongoDB, and manages images.

## 5. User Classes

| User | Access |
|---|---|
| Customer | Public menu and restaurant information |
| Administrator | Login, dashboard, foods, categories, QR code, and settings |

## 6. Functional Requirements

| ID | Requirement |
|---|---|
| FR-001 | The system shall display the restaurant name and menu at `/menu`. |
| FR-002 | The system shall show only available foods to customers unless availability filtering is not requested. |
| FR-003 | Customers shall search foods by name or description. |
| FR-004 | Customers shall filter foods by category. |
| FR-005 | An administrator shall log in with an email and password. |
| FR-006 | The system shall issue a JWT in an HttpOnly cookie after successful authentication. |
| FR-007 | The system shall reject unauthenticated protected API requests. |
| FR-008 | An administrator shall log out, invalidate the server session, and clear authentication cookies. |
| FR-009 | The system shall provide an initial administrator creation script. |
| FR-010 | Administrators shall create, view, edit, and delete foods. |
| FR-011 | Administrators shall update food prices and availability. |
| FR-012 | Administrators shall create, view, edit, and delete categories. |
| FR-013 | The system shall prevent deletion of a category containing foods unless the requirement is handled explicitly by validation. |
| FR-014 | Administrators shall upload, preview, replace, and delete food images. |
| FR-015 | The system shall reject unsupported or oversized image uploads. |
| FR-016 | Administrators shall update restaurant name, logo, address, phone, hours, and description. |
| FR-017 | The system shall generate a QR code containing the public menu URL. |
| FR-018 | Administrators shall download the generated QR code. |
| FR-019 | The dashboard shall show total, available, unavailable, and category-wise food counts. |
| FR-020 | The dashboard charts shall use MongoDB data. |
| FR-021 | The system shall return consistent JSON success and error responses. |
| FR-022 | The system shall validate image file signatures and file size before storing images. |
| FR-023 | The system shall generate a downloadable QR code from a configured public `/menu` URL only. |
| FR-024 | Administrators shall update restaurant public information and logo. |
| FR-025 | The dashboard shall display analytics aggregated from database records. |

## 7. Non-Functional Requirements

| ID | Requirement |
|---|---|
| NFR-001 | The public interface shall adapt to mobile, tablet, and desktop widths. |
| NFR-002 | Passwords shall be hashed with bcryptjs; plain-text passwords shall never be stored. |
| NFR-003 | JWT secrets shall be environment variables, never frontend source code. |
| NFR-004 | Sensitive API operations shall require authentication. |
| NFR-005 | API input shall be validated on the backend. |
| NFR-006 | The backend shall use centralized error handling. |
| NFR-007 | Database credentials shall be stored in environment variables. |
| NFR-008 | Production images shall use Cloudinary when configured. |
| NFR-009 | Local image storage shall be used only during development. |
| NFR-010 | The codebase shall use reusable React components and modular backend folders. |
| NFR-011 | API operations shall not expose passwords or authentication secrets. |
| NFR-012 | The application shall avoid Bootstrap, Tailwind CSS, jQuery, and TypeScript in this version. |
| NFR-013 | Session cookies shall be HttpOnly, SameSite protected, Secure in production, and cleared at logout. |
| NFR-014 | Unsafe cookie-authenticated requests shall require CSRF token validation. |

## 8. System Constraints

- JavaScript shall be used for both frontend and backend application code.
- React Router shall provide frontend routing.
- MongoDB collections shall be managed through Mongoose.
- The public menu shall use `/menu`.
- Administrative pages shall use the confirmed `/admin/*` routes.
- Version 1 shall support one restaurant only.

## 9. Assumptions

- One default Restaurant record exists for the application.
- An initial administrator is created separately through a setup script.
- Internet connectivity is available to scan and open the public menu.
- Cloudinary credentials are available for production deployments.
- Production uses HTTPS and configures a permitted frontend origin.

## 10. Dependencies

- MongoDB or MongoDB Atlas.
- Cloudinary for production image hosting.
- QR code generation library.
- Valid JWT and database environment variables.
- Modern browser support.

## 11. Acceptance Criteria

- A customer can open `/menu` without authentication and view valid restaurant and food data.
- A setup script can create an administrator with a bcrypt-hashed password.
- Valid login creates a usable JWT and invalid login does not.
- Protected pages and APIs reject unauthenticated access.
- Logout invalidates the server-side session version and expires cookies.
- Food and category CRUD operations persist in MongoDB.
- Image validation works and uploaded images are previewable.
- QR code output opens the configured `/menu` URL.
- Dashboard values change when MongoDB data changes.
- The interface is usable at mobile, tablet, and desktop widths.
