import { getImageProps, type StaticImageData } from "next/image";
import { cn } from "@/lib/utils";

type ThemeImage = { light: StaticImageData; dark: StaticImageData };

type ThemePictureProps = {
  alt: string;
  sizes: string;
  className?: string;
  // Used on phones, and on every screen when md is not given
  image: ThemeImage;
  md?: ThemeImage;
};

// Shows the light or dark picture to match the theme, with another crop on
// bigger screens. The hidden one is lazy, so the browser never downloads it.
export function ThemePicture({
  alt,
  sizes,
  className,
  image,
  md,
}: ThemePictureProps) {
  const propsFor = (src: StaticImageData) =>
    getImageProps({ src, alt, sizes, quality: 90 }).props;

  return (["light", "dark"] as const).map((theme) => {
    const { alt: imageAlt, ...img } = propsFor(image[theme]);
    const wide = md && propsFor(md[theme]);

    return (
      <picture
        key={theme}
        className={theme === "light" ? "dark:hidden" : "hidden dark:block"}
      >
        {wide && (
          <source
            media="(min-width: 48rem)"
            srcSet={wide.srcSet}
            sizes={sizes}
            width={wide.width}
            height={wide.height}
          />
        )}
        <img
          {...img}
          alt={imageAlt}
          className={cn("block h-auto w-full max-w-none", className)}
        />
      </picture>
    );
  });
}
