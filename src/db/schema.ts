import { pgTable, serial, text, timestamp, jsonb, integer } from "drizzle-orm/pg-core";

export const ebookProjects = pgTable("ebook_projects", {
  id: serial("id").primaryKey(),
  title: text("title").notNull().default("Untitled"),
  author: text("author").notNull().default("Anonymous"),
  theme: text("theme").notNull().default("novel"),
  subTheme: text("sub_theme").notNull().default("classic"),
  poster: text("poster").notNull().default("poster1"),
  bookData: jsonb("book_data"),
  wordCount: integer("word_count").default(0),
  chapterCount: integer("chapter_count").default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});
