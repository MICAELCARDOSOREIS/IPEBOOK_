
import { act, render } from "@testing-library/react-native";
import { BrandSplashScreen } from "@/view/components/BrandSplashScreen";

describe("BrandSplashScreen (Spec 111 / Identidade visual)", () => {
  it("encerra imediatamente no ambiente de testes e chama onFinish", async () => {
    const onFinish = jest.fn();
    let screen!: Awaited<ReturnType<typeof render>>;
    await act(async () => {
      screen = await render(<BrandSplashScreen durationMs={100} onFinish={onFinish} />);
    });

    expect(screen.toJSON()).toBeNull();
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
