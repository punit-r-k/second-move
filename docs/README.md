# Build and review guide

Follow these files in order. The working implementation is intentionally small. The backend method is the main contribution.

| File | Purpose |
| --- | --- |
| [SCOPE.md](SCOPE.md) | What this version does and leaves for later |
| [DECISIONS.md](DECISIONS.md) | Architecture and algorithm decisions, alternatives, and reasons |
| [BACKEND_PAPER.md](BACKEND_PAPER.md) | Detailed mathematical and engineering account of the implemented system |
| [API.md](API.md) | Request shapes, validation, limits, and failure behavior |
| [FRONTEND.md](FRONTEND.md) | Plain-language screen design and interaction rules |
| [SCREEN_LAYOUT.md](SCREEN_LAYOUT.md) | Screen space, height budgets, and reduced controls |
| [UX_REDESIGN.md](UX_REDESIGN.md) | Guided workflow, next-action rules, design review, and verification scope |
| [BUILD_PLAN.md](BUILD_PLAN.md) | Two-day implementation sequence and acceptance checks |
| [VALIDATION.md](VALIDATION.md) | Checks actually run and limits of the evidence |
| [OPERATIONS.md](OPERATIONS.md) | Local setup, Vercel hosting, persistence, and troubleshooting |
| [SOURCES.md](SOURCES.md) | Reused repositories, licenses, artwork checks, and skill audit |
| [original-plan](original-plan/README.md) | Preserved earlier FastAPI/SQLite design; superseded where decisions below differ |

The current source and the documents above are authoritative. The original plan remains available so that the move to Vercel can be audited.
