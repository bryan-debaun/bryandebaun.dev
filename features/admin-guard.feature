Feature: The admin API rejects everyone who is not an admin
  Every handler under /api/admin runs requireAdmin before it parses a body or
  calls the MCP server. An anonymous caller gets 401; a signed-in user who is
  not an admin gets 403; an admin gets through. The tables list every method of
  every admin route, and a unit test (src/app/__tests__/bdd-coverage.test.ts) fails
  if a route or method is added without a row here.

  These scenarios run against a real server and real Supabase sessions, never
  reach the MCP write path, and skip when the integration secrets are absent
  (issues #84, #197).

  Scenario Outline: An anonymous caller is rejected with 401
    When an anonymous caller sends <method> <path>
    Then the response status is 401

    Examples:
      | method | path                                 |
      | POST   | /api/admin/ai/bet                    |
      | POST   | /api/admin/ai/suggest                |
      | GET    | /api/admin/articles                  |
      | POST   | /api/admin/articles                  |
      | DELETE | /api/admin/articles/e2e-guard-check  |
      | PUT    | /api/admin/articles/e2e-guard-check  |
      | POST   | /api/admin/albums                    |
      | DELETE | /api/admin/albums/1                  |
      | PATCH  | /api/admin/albums/1                  |
      | GET    | /api/admin/albums/lookup             |
      | GET    | /api/admin/albums/suggest            |
      | POST   | /api/admin/artists                   |
      | DELETE | /api/admin/artists/1                 |
      | PATCH  | /api/admin/artists/1                 |
      | POST   | /api/admin/artists/1/reviews         |
      | POST   | /api/admin/authors                   |
      | GET    | /api/admin/bets                      |
      | POST   | /api/admin/bets                      |
      | DELETE | /api/admin/bets/1                    |
      | PUT    | /api/admin/bets/1                    |
      | POST   | /api/admin/bets/1/settle             |
      | GET    | /api/admin/bets/analytics            |
      | POST   | /api/admin/books                     |
      | DELETE | /api/admin/books/1                   |
      | PATCH  | /api/admin/books/1                   |
      | GET    | /api/admin/books/lookup              |
      | GET    | /api/admin/books/suggest             |
      | POST   | /api/admin/creators                  |
      | DELETE | /api/admin/creators/1                |
      | PATCH  | /api/admin/creators/1                |
      | POST   | /api/admin/games                     |
      | DELETE | /api/admin/games/1                   |
      | PATCH  | /api/admin/games/1                   |
      | GET    | /api/admin/games/lookup              |
      | GET    | /api/admin/games/suggest             |
      | POST   | /api/admin/invites                   |
      | DELETE | /api/admin/invites/1                 |
      | POST   | /api/admin/movies                    |
      | DELETE | /api/admin/movies/1                  |
      | PATCH  | /api/admin/movies/1                  |
      | GET    | /api/admin/movies/lookup             |
      | GET    | /api/admin/movies/suggest            |
      | GET    | /api/admin/resume                    |
      | PUT    | /api/admin/resume                    |
      | GET    | /api/admin/resume-requests           |
      | PATCH  | /api/admin/resume-requests/1/approve |
      | PATCH  | /api/admin/resume-requests/1/deny    |
      | POST   | /api/admin/series                    |
      | DELETE | /api/admin/series/1                  |
      | PATCH  | /api/admin/series/1                  |
      | POST   | /api/admin/series/1/reviews          |
      | POST   | /api/admin/upload                    |
      | GET    | /api/admin/users                     |

  Scenario Outline: A signed-in non-admin is rejected with 403
    When a signed-in non-admin sends <method> <path>
    Then the response status is 403

    Examples:
      | method | path                                 |
      | POST   | /api/admin/ai/bet                    |
      | POST   | /api/admin/ai/suggest                |
      | GET    | /api/admin/articles                  |
      | POST   | /api/admin/articles                  |
      | DELETE | /api/admin/articles/e2e-guard-check  |
      | PUT    | /api/admin/articles/e2e-guard-check  |
      | POST   | /api/admin/albums                    |
      | DELETE | /api/admin/albums/1                  |
      | PATCH  | /api/admin/albums/1                  |
      | GET    | /api/admin/albums/lookup             |
      | GET    | /api/admin/albums/suggest            |
      | POST   | /api/admin/artists                   |
      | DELETE | /api/admin/artists/1                 |
      | PATCH  | /api/admin/artists/1                 |
      | POST   | /api/admin/artists/1/reviews         |
      | POST   | /api/admin/authors                   |
      | GET    | /api/admin/bets                      |
      | POST   | /api/admin/bets                      |
      | DELETE | /api/admin/bets/1                    |
      | PUT    | /api/admin/bets/1                    |
      | POST   | /api/admin/bets/1/settle             |
      | GET    | /api/admin/bets/analytics            |
      | POST   | /api/admin/books                     |
      | DELETE | /api/admin/books/1                   |
      | PATCH  | /api/admin/books/1                   |
      | GET    | /api/admin/books/lookup              |
      | GET    | /api/admin/books/suggest             |
      | POST   | /api/admin/creators                  |
      | DELETE | /api/admin/creators/1                |
      | PATCH  | /api/admin/creators/1                |
      | POST   | /api/admin/games                     |
      | DELETE | /api/admin/games/1                   |
      | PATCH  | /api/admin/games/1                   |
      | GET    | /api/admin/games/lookup              |
      | GET    | /api/admin/games/suggest             |
      | POST   | /api/admin/invites                   |
      | DELETE | /api/admin/invites/1                 |
      | POST   | /api/admin/movies                    |
      | DELETE | /api/admin/movies/1                  |
      | PATCH  | /api/admin/movies/1                  |
      | GET    | /api/admin/movies/lookup             |
      | GET    | /api/admin/movies/suggest            |
      | GET    | /api/admin/resume                    |
      | PUT    | /api/admin/resume                    |
      | GET    | /api/admin/resume-requests           |
      | PATCH  | /api/admin/resume-requests/1/approve |
      | PATCH  | /api/admin/resume-requests/1/deny    |
      | POST   | /api/admin/series                    |
      | DELETE | /api/admin/series/1                  |
      | PATCH  | /api/admin/series/1                  |
      | POST   | /api/admin/series/1/reviews          |
      | POST   | /api/admin/upload                    |
      | GET    | /api/admin/users                     |

  # Without this, a guard that rejected everyone would pass both outlines above.
  # Only the read-only GETs, so nothing is written. What happens after the guard
  # (MCP or Supabase reachable, data present) is the CRUD spec's concern, so the
  # assertion is only that the guard itself did not refuse.
  Scenario Outline: An admin gets past the guard
    When an admin sends GET <path>
    Then the guard lets the request through

    Examples:
      | path                       |
      | /api/admin/articles        |
      | /api/admin/bets            |
      | /api/admin/bets/analytics  |
      | /api/admin/resume          |
      | /api/admin/resume-requests |
      | /api/admin/users           |
