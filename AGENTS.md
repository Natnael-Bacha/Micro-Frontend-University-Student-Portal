Project Description

Project title: Micro-Frontend University Student Portal
Course: SWEG5107 Software Component Design, AASTU

1. Overview

The project is a university student portal where separate teams build independent UI parts (courses, grades, payments), and a shell application combines them into one portal at run time. Each part is built, tested, packaged and deployed independently, with its own interface contract. The system is small in features but strong in component design.

2. Problem and Goal

University portals are often one large application, so a change to one area (e.g. grades) risks breaking the others and requires redeploying everything. The goal is to show how a component-based, micro-frontend architecture solves this. Each team owns one component, defines clear provided and required interfaces, and can release without touching the rest.

3. Users and Roles
   Student: views courses, checks grades, pays fees, receives notifications.
   Instructor: manages courses, enters grades, views and exports reports.
   Admin: manages users, roles, and system settings.
4. Scope: Key Features
   Shell that loads independent micro-frontends and handles login and role-based navigation.
   Courses and grades micro-frontends.
   Fee payment micro-frontend (sandbox only, no real money) with notifications.
   Grade report with filters and PDF/Excel export.

Out of scope: real payments, real student data (only synthetic data is used), and any features beyond these four.

5. Components (7)
   Component Responsibility
   Shell App Main page, routing, loads micro-frontends at run time
   Courses Micro-Frontend Course list and course management
   Grades Micro-Frontend Grade viewing and entry
   Payments Micro-Frontend Fee payment through a sandbox provider
   Auth & Roles Service Login, token, Student/Admin roles
   Notification Service E-mail or in-app messages triggered by events
   Report Service Filtered grade reports with PDF/Excel export
6. Architecture
   Composition style: hierarchical. The shell contains and loads the micro-frontends.
   Integration pattern: loose coupling. Micro-frontends talk to the services only through REST APIs documented in OpenAPI, and never call each other directly.
   Typical flow: a student logs in through the Auth Service, the shell loads the Grades micro-frontend, the admin posts a grade, and the Notification Service informs the student.
7. Common Features (from Section 6)
   Authentication and roles: Auth & Roles Service with two roles.
   Notification: reusable component triggered by events such as "grade posted" or "payment completed".
   Report management: reusable component with filters and export.
   Payment integration: a payment adapter inside the Payments micro-frontend using a sandbox provider.

RULES

Do not make any push, pull or commit without my permission. I will be the only one to push, pull or commit to the repository. You can only make changes locally and share them with me for review.
Do not make migration or database changes without my permission. I will be the only one to make migration or database changes.
