# DevFlow – Project Management Platform

DevFlow is a MERN stack project management application designed to help teams manage projects, assign tasks, track bugs, and monitor development progress from one place.

The application has two user roles – Admin and Developer. Admins can manage projects, team members, tasks, and issues, while Developers can view their assigned work and update task and issue progress.

## Features

### Authentication and User Roles
- User registration and login.
- JWT-based authentication.
- Separate Admin and Developer access.
- Protected routes and role-based permissions.

### Admin Features
- Dashboard with project and task statistics.
- Create and manage projects.
- Add developers to projects.
- Create, assign, and manage tasks.
- Report and manage bugs.
- Track project progress and team activity.

### Developer Features
- View assigned projects and tasks.
- Update task status.
- View assigned bugs and issues.
- Update issue status and add resolution notes.
- Access a dashboard showing assigned work.

### Other Features
- Input validation on frontend and backend.
- Centralized API error handling.
- Responsive user interface.
- Automated backend and frontend tests.

## Technologies Used

| Area | Technologies |
|---|---|
| Frontend | React.js, Vite, React Router |
| Styling | CSS |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Authentication | JWT, bcryptjs |
| Validation | Zod |
| API Communication | Axios |
| Testing | Node.js Test Runner, Vitest, React Testing Library |
| Development Tools | Git, GitHub, Postman, Code0 |

## Application Architecture

DevFlow follows a client-server architecture.

- **Frontend:** React handles the user interface, navigation, authentication state, and API communication.
- **Backend:** Express.js provides REST APIs and handles authentication, authorization, validation, and application logic.
- **Database:** MongoDB stores user, project, task, and issue information.
- **Security:** JWT authentication and role-based access control protect application resources.

### Architecture Overview

```text
              React Frontend
                    |
                 Axios
                    |
              Express APIs
                    |
        Authentication & Authorization
                    |
             Controllers
                    |
                Mongoose
                    |
                MongoDB
```

## Project Structure

```text
DEVFLOW/
│
├── client/
│   ├── public/
│   └── src/
│       ├── components/
│       ├── context/
│       ├── pages/
│       ├── services/
│       └── tests/
│
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── scripts/
│   │   ├── utils/
│   │   └── validators/
│   └── tests/
│
├── docs/
│   └── screenshots/
│
├── .gitignore
└── README.md
```

## Getting Started

Follow these steps to run DevFlow on your local machine.

### Prerequisites

Make sure you have the following installed:

- Node.js
- npm
- MongoDB Atlas account or a MongoDB connection
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/SamruddhiBhagwat24/DevFlow.git
cd DevFlow
```

### 2. Set Up the Backend

```bash
cd server
npm install
```

Create a `.env` file inside the `server` folder using `.env.example` as a reference.

Configure the following environment variables:

```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173

MONGO_URI=your_mongodb_connection_string

JWT_SECRET=your_strong_secret
JWT_EXPIRES_IN=7d

ADMIN_NAME=DevFlow Admin
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=your_admin_password
```

Use your own MongoDB connection string and secure credentials. Do not share or commit your `.env` file.

### 3. Create the Admin Account

From the `server` directory, run:

```bash
npm run seed:admin
```

This creates the initial Admin account using the credentials configured in your environment file.

### 4. Start the Backend

```bash
npm run dev
```

The backend runs at:

`http://localhost:5000`

### 5. Set Up the Frontend

Open another terminal:

```bash
cd client
npm install
```

Create a `.env` file inside the `client` folder:

```env
VITE_API_URL=http://localhost:5000/api
```

### 6. Start the Frontend

```bash
npm run dev
```

Open the local URL displayed by Vite, usually:

`http://localhost:5173`

You can now register a Developer account and log in using the Admin account created during setup.

## Application Screenshots

The following screenshots show the main screens and workflows of DevFlow.

### 1. Login Page

![Login](docs/screenshots/Login.png)

### 2. Sign Up Page

![Sign Up](docs/screenshots/Sign%20Up.png)

### 3. Admin Dashboard

![Admin Dashboard](docs/screenshots/Admin%20Dashboard.png)

### 4. Project Management

![Projects](docs/screenshots/Projects.png)

### 5. Task Management

![Tasks](docs/screenshots/Tasks.png)

### 6. Bug Tracker

![Bug Tracker](docs/screenshots/Bug%20Tracker.png)

### 7. Developer Dashboard

![Developer Dashboard](docs/screenshots/Developer%20Dashbaord.png)

## Testing and Verification

Testing was performed on both the frontend and backend to check application functionality, API behavior, validation, and access permissions.

| Verification | Result |
|---|---|
| Backend automated tests | 44 passed |
| Frontend automated tests | 27 passed |
| Frontend ESLint | Passed |
| Frontend production build | Passed |
| Admin workflows | Manually verified |
| Developer workflows | Manually verified |
| Role-based access | Verified |
| Browser console | No errors observed during manual checks |

### Running Tests

**Backend tests:**

```bash
cd server
npm test
```

**Frontend tests:**

```bash
cd client
npm test
```

**Frontend linting:**

```bash
npm run lint
```

**Frontend production build:**

```bash
npm run build
```

## AI Development Experience – Code0

I used the Code0 VS Code extension during development to understand the existing codebase, review backend security, improve test coverage, and examine frontend error handling.

I treated its suggestions as assistance rather than accepting everything automatically. I reviewed the relevant files, checked the suggested changes, and ran tests to verify the results.

### Development Activities Using Code0

**1. Understanding the MERN Application**

Used Code0 to analyse the frontend and backend structure, including routes, controllers, database models, authentication, and role-based access. I independently checked the implementation against the actual project files.

**Outcome:** Gained a clearer understanding of the overall application architecture and how its different modules work together.

**2. Backend API and Security Review**

Used Code0 to review authentication, JWT handling, Admin and Developer permissions, request validation, error handling, and API security. I checked its observations against the existing implementation and tests.

**Outcome:** Improved my understanding of backend security and identified which observations were confirmed issues and which were only potential concerns.

**3. Improving Backend Test Coverage**

Used Code0 to add a test in `server/tests/issues.test.js` to verify that a Developer cannot change an issue title. The expected response was HTTP 403 Forbidden.

I reviewed the test and ran the issue test suite to confirm that it passed.

**Outcome:** Added a test for restricted Developer permissions without changing the existing application logic. All 6 issue tests passed.

**4. Frontend Authentication Error Handling Review**

Used Code0 to examine how login and registration errors are handled across the frontend and backend. I reviewed the authentication pages, AuthContext, API service, backend controller, and validation logic.

**Outcome:** Confirmed that the existing error handling was working as expected, so no code changes were necessary.

### What I Learned

Working with Code0 helped me understand how AI assistance can support different stages of software development, from code analysis and debugging to testing and reviewing application behavior.

I also learned the importance of independently checking AI-generated suggestions and verifying changes through actual code inspection and testing.

## Conclusion

Building DevFlow gave me practical experience with full-stack development using the MERN stack. I worked on authentication, REST API development, database integration, role-based access, project and task management, issue tracking, and automated testing.

The project helped me strengthen my understanding of how frontend, backend, and database components work together in a complete application.

## Repository

**GitHub:** [DevFlow Repository](https://github.com/SamruddhiBhagwat24/DevFlow)

## Vercel Deployment

**Live Demo:** [https://devflow-frontend-iota.vercel.app](https://devflow-frontend-iota.vercel.app)
## Author

**Samruddhi Bhagwat**

B.E. Artificial Intelligence & Data Science  
D. Y. Patil College of Engineering, Akurdi

