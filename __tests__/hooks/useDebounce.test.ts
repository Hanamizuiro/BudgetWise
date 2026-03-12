/**
 * Unit tests for custom hooks
 * @module __tests__/hooks/hooks.test
 */

import { useDebounce } from "@/hooks/useDebounce";
import { renderHook, act } from "@testing-library/react-native";

type ValueProps<T> = { value: T };
type ValueDelayProps<T> = { value: T; delay: number };

describe("useDebounce", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("should return initial value immediately", () => {
    const { result } = renderHook(() => useDebounce("initial", 500));

    expect(result.current).toBe("initial");
  });

  it("should not update value before delay", () => {
    const { result, rerender } = renderHook<string, ValueProps<string>>(
      ({ value }) => useDebounce(value, 500),
      { initialProps: { value: "initial" } },
    );

    expect(result.current).toBe("initial");

    // Change the value
    rerender({ value: "updated" });

    // Value should not have changed yet
    expect(result.current).toBe("initial");

    // Advance timer but not enough
    act(() => {
      jest.advanceTimersByTime(300);
    });

    // Still should not have changed
    expect(result.current).toBe("initial");
  });

  it("should update value after delay", () => {
    const { result, rerender } = renderHook<string, ValueProps<string>>(
      ({ value }) => useDebounce(value, 500),
      { initialProps: { value: "initial" } },
    );

    // Change the value
    rerender({ value: "updated" });

    // Advance timer past delay
    act(() => {
      jest.advanceTimersByTime(500);
    });

    // Value should now be updated
    expect(result.current).toBe("updated");
  });

  it("should reset timer on rapid changes", () => {
    const { result, rerender } = renderHook<string, ValueProps<string>>(
      ({ value }) => useDebounce(value, 500),
      { initialProps: { value: "initial" } },
    );

    // Rapid changes
    rerender({ value: "change1" });
    act(() => {
      jest.advanceTimersByTime(200);
    });

    rerender({ value: "change2" });
    act(() => {
      jest.advanceTimersByTime(200);
    });

    rerender({ value: "change3" });
    act(() => {
      jest.advanceTimersByTime(200);
    });

    // Should still be initial since timer keeps resetting
    expect(result.current).toBe("initial");

    // Wait for the full delay
    act(() => {
      jest.advanceTimersByTime(500);
    });

    // Should now have the last value
    expect(result.current).toBe("change3");
  });

  it("should use custom delay", () => {
    const { result, rerender } = renderHook<string, ValueDelayProps<string>>(
      ({ value, delay }) => useDebounce(value, delay),
      { initialProps: { value: "initial", delay: 1000 } },
    );

    rerender({ value: "updated", delay: 1000 });

    // 500ms should not be enough
    act(() => {
      jest.advanceTimersByTime(500);
    });
    expect(result.current).toBe("initial");

    // But 1000ms should
    act(() => {
      jest.advanceTimersByTime(500);
    });
    expect(result.current).toBe("updated");
  });

  it("should work with objects", () => {
    const initialObject = { name: "test", count: 0 };
    const updatedObject = { name: "test", count: 1 };

    const { result, rerender } = renderHook<
      { name: string; count: number },
      ValueProps<{ name: string; count: number }>
    >(({ value }) => useDebounce(value, 500), {
      initialProps: { value: initialObject },
    });

    expect(result.current).toEqual(initialObject);

    rerender({ value: updatedObject });

    act(() => {
      jest.advanceTimersByTime(500);
    });

    expect(result.current).toEqual(updatedObject);
  });

  it("should work with null values", () => {
    const { result, rerender } = renderHook<
      string | null,
      ValueProps<string | null>
    >(({ value }) => useDebounce<string | null>(value, 500), {
      initialProps: { value: "initial" as string | null },
    });

    rerender({ value: null });

    act(() => {
      jest.advanceTimersByTime(500);
    });

    expect(result.current).toBeNull();
  });

  it("should cleanup timeout on unmount", () => {
    const clearTimeoutSpy = jest.spyOn(global, "clearTimeout");

    const { unmount, rerender } = renderHook<string, ValueProps<string>>(
      ({ value }) => useDebounce(value, 500),
      { initialProps: { value: "initial" } },
    );

    rerender({ value: "updated" });

    unmount();

    expect(clearTimeoutSpy).toHaveBeenCalled();
    clearTimeoutSpy.mockRestore();
  });

  it("should use default delay of 500ms when not specified", () => {
    const { result, rerender } = renderHook<string, ValueProps<string>>(
      ({ value }) => useDebounce(value),
      { initialProps: { value: "initial" } },
    );

    rerender({ value: "updated" });

    // 400ms should not be enough
    act(() => {
      jest.advanceTimersByTime(400);
    });
    expect(result.current).toBe("initial");

    // But 500ms should work
    act(() => {
      jest.advanceTimersByTime(100);
    });
    expect(result.current).toBe("updated");
  });
});
