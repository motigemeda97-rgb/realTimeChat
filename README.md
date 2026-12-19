\# MotiChat 💬



A real-time messaging application built with React, Node.js, Express, Socket.IO, MongoDB, and Clerk authentication.



MotiChat allows users to discover other registered users and communicate through real-time conversations.



\## 🌐 Live Demo



\[Open MotiChat](https://motigchat.netlify.app)



\## ✨ Features



\- User authentication with Clerk

\- Real-time messaging with Socket.IO

\- User discovery and contact search

\- Persistent message storage with MongoDB

\- Conversation history and older-message loading

\- Unread message counts

\- Read-message tracking

\- Real-time conversation activity

\- Connection and reconnection handling

\- Duplicate-message protection
## Screenshots

### Login
![MotiChat Login](screenshots/login.png)

### Sign In
![MotiChat Sign In](screenshots/sign_in.png)

### Create New Conversation
![Create New Conversation](screenshots/creat_new.png)

### Chat Interface
![MotiChat Chat Interface](screenshots/chat_interface.png)


\## 🛠️ Tech Stack



\*\*Frontend\*\*

\- React 19

\- Vite

\- Clerk React

\- Socket.IO Client

\- CSS



\*\*Backend\*\*

\- Node.js

\- Express 5

\- Socket.IO

\- MongoDB

\- Mongoose

\- Clerk Backend



\## 📁 Project Structure



```text

REAL-TIME-CHAT/

├── backend/

│   ├── models/

│   ├── src/

│   │   ├── lib/

│   │   ├── models/

│   │   ├── services/

│   │   └── index.js

│   ├── tests/

│   ├── .env.example

│   └── package.json

├── frontend/

│   ├── public/

│   ├── src/

│   ├── .env.example

│   └── package.json

├── .gitignore

├── .dockerignore

├── Dockerfile

└── README.md

```



\## 🚀 Getting Started



\### Prerequisites



\- Node.js and npm

\- MongoDB connection string

\- Clerk account and API keys

\- Git



\### 1. Clone the repository



```bash

git clone https://github.com/motigemeda97-rgb/realTimeChat.git

cd realTimeChat

```



\### 2. Configure the backend



```bash

cd backend

npm install

```



Create `backend/.env` using `.env.example`.



```env

PORT=3000

MONGODB\_URI=your\_mongodb\_connection\_string

CLERK\_SECRET\_KEY=your\_clerk\_secret\_key

```



\### 3. Configure the frontend



Open another terminal in the project root:



```bash

cd frontend

npm install

```



Create `frontend/.env` using `.env.example`.



```env

VITE\_SOCKET\_URL=http://localhost:3000

VITE\_CLERK\_PUBLISHABLE\_KEY=your\_clerk\_publishable\_key

```



\### 4. Start the backend



From the backend directory:



```bash

npm run dev

```



\### 5. Start the frontend



From the frontend directory:



```bash

npm run dev

```



Open the local URL displayed by Vite, usually `http://localhost:5173`.



\## 🔐 Environment Variables



| Variable | Description |

|---|---|

| PORT | Backend server port |

| MONGODB\_URI | MongoDB connection string |

| CLERK\_SECRET\_KEY | Clerk secret key |

| VITE\_SOCKET\_URL | Backend Socket.IO URL |

| VITE\_CLERK\_PUBLISHABLE\_KEY | Clerk publishable key |



Never commit real `.env` files or expose secret credentials.



\## 🧪 Available Scripts



\*\*Backend\*\*



\- `npm run dev` — Start development server

\- `npm start` — Start production server

\- `npm run build` — Build backend distribution



\*\*Frontend\*\*



\- `npm run dev` — Start development server

\- `npm run build` — Build frontend

\- `npm run preview` — Preview production build

\- `npm run lint` — Run Oxlint



\## 🏗️ Architecture



MotiChat uses a client-server architecture:



1\. React provides the user interface.

2\. Clerk handles authentication.

3\. Express provides HTTP API endpoints.

4\. Socket.IO handles real-time communication.

5\. MongoDB stores message data.

6\. Mongoose manages database models.



\## 👨‍💻 Author



\*\*Moti Gemeda\*\*



Software Engineering Student | Full-Stack Developer



GitHub: \[@motigemeda97-rgb](https://github.com/motigemeda97-rgb)



\## 📄 License



No license has been specified yet.



