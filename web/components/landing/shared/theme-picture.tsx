import { getImageProps, type StaticImageData } from "next/image";
import { cn } from "@/lib/utils";

type ThemeImage = { light: StaticImageData; dark: StaticImageData };

type ThemePictureProps = {
  alt: string;
  sizes: string;
  className?: string;
  // Used on phones, and on every screen when md and xl are not given
  image: ThemeImage;
  md?: ThemeImage;
  xl?: ThemeImage;
};

// Shows the light or dark picture to match the theme, with other crops on
// bigger screens. The hidden one is lazy, so the browser never downloads it.
export function ThemePicture({
  alt,
  sizes,
  className,
  image,
  md,
  xl,
}: ThemePictureProps) {
  const propsFor = (src: StaticImageData) =>
    getImageProps({ src, alt, sizes, quality: 90 }).props;

  return (["light", "dark"] as const).map((theme) => {
    const { alt: imageAlt, ...img } = propsFor(image[theme]);
    const sources = [
      { media: "(min-width: 80rem)", src: xl?.[theme] },
      { media: "(min-width: 48rem)", src: md?.[theme] },
    ];

    return (
      <picture
        key={theme}
        className={theme === "light" ? "dark:hidden" : "hidden dark:block"}
      >
        {sources.map(({ media, src }) => {
          if (!src) return null;
          const { srcSet, width, height } = propsFor(src);
          return (
            <source
              key={media}
              media={media}
              srcSet={srcSet}
              sizes={sizes}
              width={width}
              height={height}
            />
          );
        })}
        <img
          {...img}
          alt={imageAlt}
          className={cn("block h-auto w-full max-w-none", className)}
        />
      </picture>
    );
  });
}
