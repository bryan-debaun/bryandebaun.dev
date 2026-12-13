Feature: Admin pages render only for admins
  Every page under /admin calls requireAdminPage before it loads anything: an
  anonymous visitor is redirected to /login, carrying the page as ?next= so
  signing in comes straight back to it (#196), and a signed-in non-admin to
  the home page. The full résumé is different on purpose: it answers 404, not a
  redirect, so its existence isn't advertised (it also admits a one-off
  x-resume-token header, which these scenarios never send).

  The page list is checked against src/app/admin by
  src/app/__tests__/bdd-coverage.test.ts.

  Scenario Outline: An anonymous visitor is sent to the login page
    When an anonymous caller opens <page>
    Then they are redirected to /login to come back to <page>

    Examples:
      | page                                   |
      | /admin                                 |
      | /admin/articles                        |
      | /admin/articles/new                    |
      | /admin/articles/e2e-guard-check/edit   |
      | /admin/bets                            |
      | /admin/resume                          |
      | /admin/resume-requests                 |
      | /admin/users                           |

  Scenario Outline: A signed-in non-admin is sent to the home page
    When a signed-in non-admin opens <page>
    Then they are redirected to /

    Examples:
      | page                                   |
      | /admin                                 |
      | /admin/articles                        |
      | /admin/articles/new                    |
      | /admin/articles/e2e-guard-check/edit   |
      | /admin/bets                            |
      | /admin/resume                          |
      | /admin/resume-requests                 |
      | /admin/users                           |

  Scenario: An admin sees the admin dashboard
    When an admin opens /admin
    Then the response status is 200

  Scenario: The full résumé is hidden from an anonymous visitor
    When an anonymous caller opens /resume/full
    Then the response status is 404

  Scenario: The full résumé is hidden from a signed-in non-admin
    When a signed-in non-admin opens /resume/full
    Then the response status is 404
