import { OperationsService } from './operations.service';

describe('OperationsService', () => {
  it('records low-cardinality request metrics and dependency state', () => {
    const service = new OperationsService();
    service.recordRequest('get', '/api/v1/people/04f32c78-51a8-4dcc-9280-a36422f047b5', 200, 12.5);
    service.setDependency('database', true);
    const output = service.prometheus();
    expect(output).toContain('citisphere_dependency_up{name="database"} 1');
    expect(output).toContain('route="/api/v1/people/:id"');
    expect(output).toContain('status="200"} 1');
  });
});
