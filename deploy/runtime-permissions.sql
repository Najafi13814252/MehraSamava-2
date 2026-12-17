-- Run once as the schema owner after applying migrations.
-- Assign this NOLOGIN group to a separate application login; that login must
-- NOT own the database/schema, be a superuser, or inherit the migration role.
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'mehra_runtime') THEN
    CREATE ROLE mehra_runtime NOLOGIN;
  END IF;
END $$;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO mehra_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  "User", "Otp", "Session", "Book", "Chapter", "Category", "_CategoryToBook",
  "Banner", "HowItWorksStep", "Faq", "Contest", "Question",
  "Prize", "ContestEntry", "Winner", "Draw", "Order", "OrderItem", "CartItem",
  "Payment", "SecurityRateLimit"
TO mehra_runtime;
