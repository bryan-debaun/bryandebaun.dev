Feature: The site's other access boundaries hold
  Outside /api/admin, four endpoints decide who may do what: /api/auth/me tells
  the browser whether the session is an admin, résumé requests need a signed-in
  user, résumé downloads need a signed link, and cache revalidation needs a
  shared secret. None of these scenarios writes anything.

  Scenario: Without a session, nobody is signed in
    When an anonymous caller sends GET /api/auth/me
    Then the response status is 401

  Scenario: A signed-in non-admin is told they are not an admin
    When a signed-in non-admin sends GET /api/auth/me
    Then the response status is 200
    And the caller is not reported as an admin

  Scenario: An admin is told they are an admin
    When an admin sends GET /api/auth/me
    Then the response status is 200
    And the caller is reported as an admin

  Scenario: Requesting the full résumé needs a signed-in user
    When an anonymous caller sends POST /api/resume-requests
    Then the response status is 401

  # One bare 404 for every failure, so the endpoint reveals nothing about
  # whether a token was close or the file exists.
  Scenario Outline: A résumé download without a valid signed link is not found
    When an anonymous caller sends GET <path>
    Then the response status is 404

    Examples:
      | path                                   |
      | /api/resume/download                   |
      | /api/resume/download?t=not-a-real-link |

  # The integration config gives the server it starts a throwaway
  # REVALIDATE_SECRET, so these get 401 rather than 503 "not configured".
  Scenario: Revalidation without the secret is refused
    When an anonymous caller sends POST /api/revalidate
    Then the response status is 401

  Scenario: Revalidation with the wrong secret is refused
    When an anonymous caller sends POST /api/revalidate with the header x-revalidate-secret set to "not-the-secret"
    Then the response status is 401
