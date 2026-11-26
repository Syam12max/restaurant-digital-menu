# DineFlow Project Overview

## 1. Project Introduction

DineFlow is a responsive restaurant digital menu and management system. Customers open a restaurant menu by scanning a QR code, while authorized administrators maintain restaurant information, food items, categories, images, and menu analytics.

Version 1 is a single-restaurant application. It is an internet menu and management platform, not an ordering or payment system.

## 2. Problem Statement

Restaurants commonly maintain printed or frequently outdated menus. These menus are difficult to update, expensive to reprint, and do not provide restaurant administrators with usage or inventory visibility. DineFlow provides a public digital menu and a protected dashboard for timely, centralized menu management.

## 3. Project Objectives

- Provide customers with a fast, readable, mobile-friendly menu.
- Allow administrators to add, edit, search, categorize, and remove food items.
- Support image uploads and food availability status.
- Provide a QR code that always opens the public menu.
- Display menu analytics based on MongoDB data.
- Keep restaurant credentials and operational data protected.
- Produce a maintainable foundation for future restaurant features.

## 4. Target Users

### Customers

Customers include dine-in guests and other people who open the public menu. They do not need an account.

### Administrators

Administrators manage the restaurant, menu, categories, images, and dashboard. They authenticate with an administrator account created through a secure setup script.

## 5. Project Scope

### Included

- Public restaurant information and `/menu` page.
- Search and category filtering.
- Food cards with images, prices, descriptions, and availability.
- Administrator login and logout.
- Protected administrator pages.
- Food and category CRUD.
- Food image upload, preview, replacement, and deletion.
- QR code generation and download.
- Restaurant settings management.
- Database-backed dashboard analytics.
- Responsive desktop, tablet, and mobile layouts.

### Excluded

- Online payments.
- Food delivery.
- Table reservations.
- Public administrator registration.
- Customer accounts.
- Orders and checkout.
- Multi-restaurant administration.

## 6. Key Features

| Area | Feature |
|---|---|
| Customer Website | Public menu, search, category filter, restaurant information |
| Authentication | bcrypt password hashing, JWT login, protected routes |
| Food Management | Add, view, edit, delete, price, availability |
| Category Management | Add, view, edit, and delete categories |
| Image Management | Upload, preview, replace, validate, and delete images |
| QR Codes | Generate and download a QR code for `/menu` |
| Analytics | Totals and category distribution based on database records |
| Settings | Restaurant name, logo, address, phone, hours, and description |

## 7. Technology Stack

- Frontend: React.js, JavaScript, HTML5, CSS3, React Router, Axios, Recharts
- Backend: Node.js, Express.js
- Database: MongoDB, Mongoose
- Authentication: JWT, bcryptjs
- Image storage: Cloudinary in production, local storage in development
- QR codes: Server-side QR code generation library
- Configuration: dotenv and CORS
- Version control: Git

## 8. Expected Outcomes

The delivered system should allow customers to browse an accurate menu and allow one restaurant administrator to update that menu securely. The public menu should remain responsive and fast, while administrative operations should be validated and reflected in MongoDB immediately.
