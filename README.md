# PagePin

Pin comments to a website or screenshot. Export one PNG with numbered marks and the comments below the image.

Open [index.html](index.html) locally in desktop Google Chrome. PagePin runs from this one file. No installation, server, or account is required.

## Review a website

1. Paste an HTTP or HTTPS address. PagePin uses HTTPS if you omit the scheme.
2. Select **Open website**.
3. Browse to the view you want to review.
4. Select **Freeze**. The first time Chrome asks what to share, choose **This Tab** (PagePin).
5. Click a spot or drag a box. Type your comment.
6. Select **Save PNG** to download the annotated view.
7. Select **Resume live** to continue browsing. Chrome can reuse the same capture permission until sharing stops.

Use the view menu to reopen a view with comments. Save each view separately. **Close website** stops capture and keeps your comments available in PagePin.

### If a site blocks embedding or sign-in

Select **Open separately** in the toolbar. Browse in the new tab. Return to PagePin and select **Freeze**. When Chrome prompts you, choose the **website tab**. Check your selection carefully. PagePin captures the visible contents of the tab you select, even if you navigate to a different site in that tab. **End review** stops sharing and leaves the website tab open.

Some sites or browser policies can restrict capture. You can also annotate an existing screenshot.

## Review a screenshot

Select **Choose file**, paste an image, or drop a PNG, JPEG, or WebP onto PagePin. Click a spot or drag a box to add a comment. Select **Copy image** or **Save PNG**.

## Privacy

PagePin keeps screenshots and comments in memory. Reloading or closing the page clears drafts. PagePin does not upload your annotations. Websites you visit receive your requests and any actions you take. Check exported images for sensitive information before sharing them.

## Run the browser checks

Only the tests require Node.js, Playwright, and a local installation of desktop Google Chrome. Run these commands in the project folder.

```sh
npm install --no-save --package-lock=false playwright
node pagepin.test.cjs
```

The checks use offline test pages and temporary browser profiles. They cover URL validation, scrolling and clicking, repeated freezes, a site that blocks embedding, and annotated PNG export.
