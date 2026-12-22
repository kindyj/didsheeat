# Glossary

One word for each concept, the same in the schema, the API, the code and the screens. Add a word here before using it anywhere else.

| Word           | Means                                                                                                      | Do not say                        |
| -------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------- |
| **household**  | The people who track the same babies together, and everything they record. Every entry belongs to one.     | family, group, account, team      |
| **caregiver**  | A person who signs in: a parent, a partner, a sitter. Belongs to a household.                              | user, parent, member              |
| **baby**       | A child being tracked. A household can have several.                                                       | child, kid, infant                |
| **entry**      | One thing a caregiver recorded about a moment: a feeding, a pumping, a diaper or a weigh-in.               | event, log, record, item          |
| **feeding**    | A baby being fed, at the breast (a side and a duration) or from a bottle (its contents and `volume_ml`).   | meal, nursing, feed               |
| **pumping**    | A caregiver expressing milk: `volume_ml` for each side and a duration. It belongs to no baby.              | expression, pump session          |
| **diaper**     | A diaper change: wet, dirty or both.                                                                       | nappy, change, potty              |
| **weigh-in**   | A baby's weight at a moment, in `weight_grams`.                                                            | weight, measurement, growth       |
| **outbox**     | The entries saved on the device that the server has not confirmed yet. Sending one twice leaves one entry. | queue, sync list, pending, drafts |
| **account**    | A caregiver's own email address and password. Deleting it deletes the caregiver.                           | login, profile                    |
| **sign-up**    | An email address and password waiting for the mailed link. There is no caregiver until it is opened.       | registration, pending user        |
| **session**    | One signed-in device. Its bearer token is shown once, at sign-in.                                          | login, device                     |
| **invitation** | A mailed link that moves the caregiver with that address into the household.                               | invite, request                   |

In code a weigh-in is `weigh_in` in a column or field name and `weigh-ins/` as a folder.
