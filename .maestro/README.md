# Maestro flows

End-to-end flows for touch, keyboard and scrolling behaviour that Jest cannot see.
They target the app id `app.ricettario` and the German UI (the test phone's language).

Run them against a preview build (bundled JavaScript, no dev launcher):

```bash
eas build --profile preview --platform android
adb install <downloaded .apk>
maestro test .maestro
```

Single flow: `maestro test .maestro/reorder-steps.yaml`. Install Maestro from
https://maestro.mobile.dev.

| Flow                     | Checks                                             |
| ------------------------ | -------------------------------------------------- |
| `create-and-cook.yaml`   | create a recipe, list, detail, cooking mode steps  |
| `reorder-steps.yaml`     | drag in the reorder sheet, order kept after saving |
| `discard-changes.yaml`   | leave guard asks, discard leaves without saving    |
| `typing.yaml`            | long text in the form fields keeps every character |
| `shopping-to-stock.yaml` | add to the list, check off, move to the stock      |
| `discover.yaml`          | atlas, dish page, prefilled new recipe             |

Flows use `testID`s; when a screen changes, keep its ids or update the flows.
