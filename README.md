# DevToSoft website

The website of DevToSoft, a software company in Bangladesh. It has a public site, a projects section and an admin panel for editing the content.

**Live site:** https://devtosoft.vercel.app

## Features

- Homepage with services, case studies, pricing, FAQ and a contact form
- Projects list with a page for each project
- Admin panel to edit the text of the homepage sections
- Content, projects and contact messages stored in PostgreSQL

## Getting started

You need Node.js and a PostgreSQL database.

```bash
git clone https://github.com/0xzahed/devtosoft.git
cd devtosoft
npm install
cp .env.example .env
```

Set these values in `.env`:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `ADMIN_EMAIL` | Email for the admin login |
| `ADMIN_PASSWORD` | Admin password. Choose your own, do not keep the example value |

Then create the tables and the admin user, and start the site:

```bash
npm run db:setup
npm run dev
```

The admin panel is at `/admin`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Build for production |
| `npm run db:setup` | Create the tables and seed the data |
| `npm run lint` | Check the code with ESLint |
| `npm run format` | Format the code with Prettier |

## Project structure

```text
db/                    database schema, migration and seed scripts
src/routes/            pages, including /admin and /projects
src/components/site/   homepage sections
src/lib/               content, projects and server code
```

## Built with

TanStack Start, React 19, TypeScript, Tailwind CSS 4 and PostgreSQL. The project is also connected to [Lovable](https://lovable.dev).
